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

/** Avoid "go" — collides with golf talk / stage name. */
const START_WORDS = ["start", "begin", "timer", "play", "commence"];
const STOP_WORDS = ["stop", "pause", "finish", "end", "halt", "done", "hold"];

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

function tokenHits(token: string, targets: string[]): boolean {
  const t = token.replace(/[^a-z]/g, "");
  if (t.length < 3) return false;
  for (const target of targets) {
    if (t === target) return true;
    // Partial catch while still speaking ("star…", "sto…").
    if (t.length >= 3 && target.startsWith(t)) return true;
    if (t.startsWith(target)) return true;
    const maxDist = target.length <= 4 ? 1 : 2;
    if (t.length >= target.length - 1 && levenshtein(t, target) <= maxDist) return true;
  }
  return false;
}

function detectCommands(raw: string): { start: boolean; stop: boolean } {
  const text = raw.trim().toLowerCase();
  if (!text) return { start: false, stop: false };

  let start =
    /\b(start(\s+timer)?|begin(\s+now)?|timer\s*start|play\s*timer|commence)\b/.test(text);
  let stop = /\b(stop(\s+timer)?|pause|finish|end(\s+timer)?|halt|hold|all\s+done|i'?m\s+done)\b/.test(
    text,
  );

  for (const tok of text.split(/\s+/)) {
    if (tokenHits(tok, START_WORDS)) start = true;
    if (tokenHits(tok, STOP_WORDS)) stop = true;
  }
  return { start, stop };
}

/**
 * Listens for spoken start / stop to drive a timer.
 * Tuned for a phone at arm’s length while the player is moving:
 * auto-gain mic, fuzzy matching, multiple alternatives, fast restarts.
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
}): { listening: boolean; supported: boolean; error: string | null } {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [supported, setSupported] = useState(false);
  const onStartRef = useRef(onStart);
  const onStopRef = useRef(onStop);
  const onDeniedRef = useRef(onDenied);
  const runningRef = useRef(running);
  const lastCmdAt = useRef(0);
  const recentText = useRef("");
  const recentAt = useRef(0);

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
    let micStream: MediaStream | null = null;

    const clearRestart = () => {
      if (restartTimer) {
        clearTimeout(restartTimer);
        restartTimer = null;
      }
    };

    const fire = (kind: "start" | "stop") => {
      const now = Date.now();
      // Short debounce so a second shout still works, without double-firing.
      if (now - lastCmdAt.current < 650) return;
      lastCmdAt.current = now;
      recentText.current = "";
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
      // Keep a short rolling buffer — distant speech often arrives in pieces.
      if (now - recentAt.current > 1600) recentText.current = "";
      recentAt.current = now;
      const combined = `${recentText.current} ${raw}`.trim().slice(-120);
      recentText.current = combined;

      const { start: wantsStart, stop: wantsStop } = detectCommands(combined);
      if (!wantsStop && !wantsStart) {
        // Also try the latest chunk alone (fresh utterance).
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
        scheduleRestart(gen, 180);
      }
    };

    const scheduleRestart = (gen: number, delay = 120) => {
      if (!alive || gen !== generation) return;
      clearRestart();
      restartTimer = setTimeout(() => {
        if (!alive || gen !== generation) return;
        // Rebuild after repeated no-speech / network death — more reliable outdoors.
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
      // More guesses helps when the player is far from the phone.
      next.maxAlternatives = 5;
      next.lang = "en-AU";

      next.onstart = () => {
        if (!alive || gen !== generation) return;
        starting = false;
        setListening(true);
        setError(null);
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

          for (const transcript of alts) {
            const hit = detectCommands(transcript);
            if (chunk.isFinal || hit.start || hit.stop) {
              handleUtterance(transcript);
              break;
            }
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
        // no-speech / network / whatever — restart quickly so we keep “hearing”.
        scheduleRestart(gen, code === "no-speech" ? 60 : 140);
      };

      next.onend = () => {
        if (!alive || gen !== generation) return;
        starting = false;
        scheduleRestart(gen, 80);
      };

      safeStart(next, gen);
    };

    // Warm the mic with auto-gain and less noise suppression so distant speech survives.
    const boot = async () => {
      try {
        if (navigator.mediaDevices?.getUserMedia) {
          micStream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: false,
              autoGainControl: true,
            },
          });
        }
      } catch {
        // SpeechRecognition may still prompt / work without a pre-opened stream.
      }
      if (!alive) {
        micStream?.getTracks().forEach((t) => t.stop());
        return;
      }
      build();
    };

    void boot();

    return () => {
      alive = false;
      clearRestart();
      generation += 1;
      const cur = rec;
      rec = null;
      if (cur) {
        cur.onresult = null;
        cur.onerror = null;
        cur.onend = null;
        cur.onstart = null;
        try {
          cur.abort();
        } catch {
          /* ignore */
        }
      }
      micStream?.getTracks().forEach((t) => t.stop());
      micStream = null;
      setListening(false);
    };
  }, [enabled]);

  return { listening, supported, error };
}
