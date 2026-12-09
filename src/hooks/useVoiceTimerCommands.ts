"use client";

import { useEffect, useRef, useState } from "react";

type SpeechResult = {
  isFinal?: boolean;
  length: number;
  [index: number]: { transcript: string; confidence?: number };
};

type SpeechRec = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onresult: ((ev: {
    resultIndex: number;
    results: ArrayLike<SpeechResult>;
  }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
  onaudiostart: (() => void) | null;
  onsoundstart: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

function getSpeechRecognition(): (new () => SpeechRec) | null {
  if (typeof window === "undefined") return null;
  const w = window as Window & {
    SpeechRecognition?: new () => SpeechRec;
    webkitSpeechRecognition?: new () => SpeechRec;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Prefer AU English for this academy, but fall back to the phone language
 * (or en-US) — wrong locale makes distant “start/stop” much worse.
 */
function pickSpeechLang(): string {
  if (typeof navigator === "undefined") return "en-AU";
  const raw = (navigator.languages?.[0] || navigator.language || "en-AU").trim();
  if (/^en(-|$)/i.test(raw)) return raw;
  return "en-AU";
}

/** Avoid "go" alone — collides with golf talk / stage name. */
const START_WORDS = [
  "start",
  "begin",
  "timer",
  "play",
  "commence",
  "launch",
  "ready",
  "kick",
];
const STOP_WORDS = [
  "stop",
  "pause",
  "finish",
  "end",
  "halt",
  "done",
  "hold",
  "cut",
  "enough",
  "cancel",
  "freeze",
];

/** Common distant / outdoor mishears for short commands. */
const START_ALIASES = [
  "stark",
  "starch",
  "tart",
  "spark",
  "started",
  "starting",
  "begins",
  "begun",
];
const STOP_ALIASES = [
  "stock",
  "stope",
  "stopped",
  "stopping",
  "shop",
  "top",
  "stuff",
  "paused",
  "ended",
];

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 0; i < a.length; i++) {
    let prev = i;
    row[0] = i + 1;
    for (let j = 0; j < b.length; j++) {
      const cur = row[j + 1];
      const cost = a[i] === b[j] ? 0 : 1;
      row[j + 1] = Math.min(row[j + 1] + 1, row[j] + 1, prev + cost);
      prev = cur;
    }
  }
  return row[b.length];
}

function tokenHits(token: string, targets: string[], loose = false): boolean {
  const t = token.replace(/[^a-z]/g, "");
  if (t.length < 3) return false;
  for (const target of targets) {
    if (t === target) return true;
    if (t.length >= 3 && target.startsWith(t)) return true;
    if (t.startsWith(target) && t.length <= target.length + 3) return true;
    const maxDist = loose
      ? target.length <= 4
        ? 1
        : 2
      : target.length <= 4
        ? 1
        : 2;
    if (t.length >= Math.max(3, target.length - 1) && levenshtein(t, target) <= maxDist) {
      return true;
    }
  }
  return false;
}

function detectCommands(raw: string): { start: boolean; stop: boolean } {
  const text = raw
    .trim()
    .toLowerCase()
    .replace(/[.,!?]/g, " ")
    .replace(/\s+/g, " ");
  if (!text) return { start: false, stop: false };

  let start =
    /\b(start(\s+(timer|now|it))?|begin(\s+(now|timer))?|timer(\s+start)?|play(\s+timer)?|commence|launch|kick\s*off|i'?m\s+ready|get\s+ready)\b/.test(
      text,
    );
  let stop =
    /\b(stop(\s+(timer|now|it))?|pause|finish|end(\s+(timer|it))?|halt|hold|cut|enough|cancel|freeze|all\s+done|i'?m\s+done|that'?s\s+(it|enough)|time'?s?\s+up)\b/.test(
      text,
    );

  for (const tok of text.split(/\s+/)) {
    if (tokenHits(tok, START_WORDS, true) || tokenHits(tok, START_ALIASES, true)) start = true;
    if (tokenHits(tok, STOP_WORDS, true) || tokenHits(tok, STOP_ALIASES, true)) stop = true;
  }
  return { start, stop };
}

function buzzPhone() {
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate?.(40);
    }
  } catch {
    /* ignore */
  }
}

function chirpConfirm() {
  try {
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 880;
    gain.gain.value = 0.0001;
    osc.connect(gain);
    gain.connect(ctx.destination);
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    osc.start(t);
    osc.stop(t + 0.14);
    void ctx.resume();
    window.setTimeout(() => {
      void ctx.close();
    }, 220);
  } catch {
    /* ignore */
  }
}

/**
 * Listens for spoken start / stop to drive a timer.
 * Tuned for a phone at arm’s length outdoors: exclusive mic for SpeechRecognition,
 * fuzzy + mishear aliases, rolling buffer, fast restarts, hear-back UI.
 */
export function useVoiceTimerCommands({
  enabled,
  running,
  onStart,
  onStop,
  onDenied,
}: {
  enabled: boolean;
  /** When true, only "stop" is accepted; when false, only "start". */
  running: boolean;
  onStart: () => void;
  onStop: () => void;
  /** Called when mic permission is blocked so the UI can flip the toggle off. */
  onDenied?: () => void;
}): {
  listening: boolean;
  supported: boolean;
  error: string | null;
  /** Latest words the recognizer returned (for “is it hearing me?” feedback). */
  lastHeard: string | null;
  heardCommand: "start" | "stop" | null;
} {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [supported, setSupported] = useState(false);
  const [lastHeard, setLastHeard] = useState<string | null>(null);
  const [heardCommand, setHeardCommand] = useState<"start" | "stop" | null>(null);
  const onStartRef = useRef(onStart);
  const onStopRef = useRef(onStop);
  const onDeniedRef = useRef(onDenied);
  const runningRef = useRef(running);
  const lastCmdAt = useRef(0);
  const recentText = useRef("");
  const recentAt = useRef(0);
  const heardClearTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setSupported(getSpeechRecognition() != null);
  }, []);

  useEffect(() => {
    onStartRef.current = onStart;
    onStopRef.current = onStop;
    onDeniedRef.current = onDenied;
  }, [onStart, onStop, onDenied]);

  useEffect(() => {
    runningRef.current = running;
  }, [running]);

  useEffect(() => {
    if (!enabled) {
      setListening(false);
      setError(null);
      setLastHeard(null);
      setHeardCommand(null);
      return;
    }

    const Ctor = getSpeechRecognition();
    if (!Ctor) {
      setError("Voice commands need Chrome or Edge on this device.");
      setListening(false);
      return;
    }

    let alive = true;
    let rec: SpeechRec | null = null;
    let restartTimer: ReturnType<typeof setTimeout> | null = null;
    let starting = false;
    let generation = 0;
    const speechLang = pickSpeechLang();

    const clearRestart = () => {
      if (restartTimer) {
        clearTimeout(restartTimer);
        restartTimer = null;
      }
    };

    const fire = (kind: "start" | "stop") => {
      const now = Date.now();
      // Short debounce so a second shout still works, without double-firing.
      if (now - lastCmdAt.current < 500) return;
      lastCmdAt.current = now;
      recentText.current = "";
      setHeardCommand(kind);
      if (heardClearTimer.current) clearTimeout(heardClearTimer.current);
      heardClearTimer.current = setTimeout(() => setHeardCommand(null), 1800);
      buzzPhone();
      chirpConfirm();
      if (kind === "start") {
        runningRef.current = true;
        onStartRef.current();
      } else {
        runningRef.current = false;
        onStopRef.current();
      }
    };

    const handleUtterance = (raw: string) => {
      const now = Date.now();
      setLastHeard(raw.trim().slice(0, 80));
      // Keep a short rolling buffer — distant speech often arrives in pieces.
      if (now - recentAt.current > 2200) recentText.current = "";
      recentAt.current = now;
      const combined = `${recentText.current} ${raw}`.trim().slice(-140);
      recentText.current = combined;

      const { start: wantsStart, stop: wantsStop } = detectCommands(combined);
      if (!wantsStop && !wantsStart) {
        const alone = detectCommands(raw);
        if (!alone.start && !alone.stop) return;
        if (runningRef.current) {
          if (alone.stop) fire("stop");
        } else if (alone.start) {
          fire("start");
        }
        return;
      }

      if (runningRef.current) {
        if (wantsStop) fire("stop");
      } else if (wantsStart) {
        fire("start");
      }
    };

    const safeStart = (instance: SpeechRec, gen: number) => {
      if (!alive || gen !== generation || starting) return;
      starting = true;
      try {
        instance.start();
      } catch {
        starting = false;
        setListening(false);
        scheduleRestart(gen, 120);
      }
    };

    const scheduleRestart = (gen: number, delay = 50) => {
      if (!alive || gen !== generation) return;
      clearRestart();
      restartTimer = setTimeout(() => {
        if (!alive || gen !== generation) return;
        build();
      }, delay);
    };

    const build = () => {
      if (!alive) return;
      clearRestart();
      const gen = ++generation;
      starting = false;

      const prev = rec;
      rec = null;
      if (prev) {
        prev.onresult = null;
        prev.onerror = null;
        prev.onend = null;
        prev.onstart = null;
        prev.onaudiostart = null;
        prev.onsoundstart = null;
        try {
          prev.abort();
        } catch {
          /* ignore */
        }
      }

      const next = new Ctor();
      rec = next;
      next.continuous = true;
      next.interimResults = true;
      next.maxAlternatives = 5;
      next.lang = speechLang;

      next.onstart = () => {
        if (!alive || gen !== generation) return;
        starting = false;
        setListening(true);
        setError(null);
      };

      next.onaudiostart = () => {
        if (!alive || gen !== generation) return;
        setListening(true);
      };

      next.onsoundstart = () => {
        if (!alive || gen !== generation) return;
        setListening(true);
      };

      next.onresult = (ev) => {
        if (!alive || gen !== generation) return;
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const chunk = ev.results[i];
          if (!chunk) continue;
          const alts: string[] = [];
          for (let a = 0; a < Math.min(chunk.length || 1, 5); a++) {
            const t = chunk[a]?.transcript?.trim();
            if (t) alts.push(t);
          }
          if (alts.length === 0) continue;

          // Prefer any alternative that already looks like a command (distant speech).
          let picked = alts[0]!;
          for (const transcript of alts) {
            const hit = detectCommands(transcript);
            if (hit.start || hit.stop) {
              picked = transcript;
              break;
            }
          }

          const hit = detectCommands(picked);
          if (chunk.isFinal || hit.start || hit.stop) {
            handleUtterance(picked);
          } else if (!chunk.isFinal) {
            setLastHeard(picked.slice(0, 80));
          }
        }
      };

      next.onerror = (ev) => {
        if (!alive || gen !== generation) return;
        starting = false;
        const code = ev.error ?? "";
        if (code === "not-allowed" || code === "service-not-allowed") {
          setError("Microphone permission is needed for voice start / stop.");
          setListening(false);
          alive = false;
          clearRestart();
          onDeniedRef.current?.();
          return;
        }
        if (code === "aborted") return;
        if (code === "audio-capture") {
          setError("No microphone found.");
          setListening(false);
          alive = false;
          onDeniedRef.current?.();
          return;
        }
        // no-speech / network — restart ASAP so the deaf gap stays tiny.
        scheduleRestart(gen, code === "no-speech" ? 30 : 80);
      };

      next.onend = () => {
        if (!alive || gen !== generation) return;
        starting = false;
        scheduleRestart(gen, 40);
      };

      safeStart(next, gen);
    };

    // Ask for mic permission once, then release the stream so SpeechRecognition
    // owns the mic alone (holding a second stream made hearing worse on phones).
    const boot = async () => {
      try {
        if (navigator.mediaDevices?.getUserMedia) {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          stream.getTracks().forEach((t) => t.stop());
        }
      } catch {
        // SpeechRecognition may still prompt / work without a pre-open.
      }
      if (!alive) return;
      build();
    };

    void boot();

    return () => {
      alive = false;
      clearRestart();
      if (heardClearTimer.current) clearTimeout(heardClearTimer.current);
      generation += 1;
      const cur = rec;
      rec = null;
      if (cur) {
        cur.onresult = null;
        cur.onerror = null;
        cur.onend = null;
        cur.onstart = null;
        cur.onaudiostart = null;
        cur.onsoundstart = null;
        try {
          cur.abort();
        } catch {
          /* ignore */
        }
      }
      setListening(false);
    };
  }, [enabled]);

  return { listening, supported, error, lastHeard, heardCommand };
}
