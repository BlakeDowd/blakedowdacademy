"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, Scissors } from "lucide-react";
import { formatTrimTime, readVideoDuration, trimVideoFile } from "@/lib/trimVideo";

/** Fullscreen trim step after recording (or before adding a picked file). */
export function GamePlanVideoTrim({
  file,
  onDone,
  onCancel,
}: {
  file: File;
  onDone: (file: File) => void;
  onCancel: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const url = useMemo(() => URL.createObjectURL(file), [file]);
  const [duration, setDuration] = useState(0);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(0);
  const [current, setCurrent] = useState(0);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loadingMeta, setLoadingMeta] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoadingMeta(true);
    void readVideoDuration(file)
      .then((d) => {
        if (cancelled) return;
        setDuration(d);
        setStart(0);
        setEnd(d);
        setLoadingMeta(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Couldn't open this video.");
        setLoadingMeta(false);
      });
    return () => {
      cancelled = true;
    };
  }, [file]);

  useEffect(() => () => URL.revokeObjectURL(url), [url]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !duration) return;
    const onTime = () => {
      const t = v.currentTime;
      setCurrent(t);
      if (t >= end - 0.05) {
        v.pause();
        v.currentTime = start;
      }
    };
    v.addEventListener("timeupdate", onTime);
    return () => v.removeEventListener("timeupdate", onTime);
  }, [duration, start, end]);

  const clipLen = Math.max(0, end - start);

  const previewClip = async () => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = start;
    await v.play().catch(() => undefined);
  };

  const apply = async () => {
    if (busy) return;
    // Near-full length — keep original (avoids needless re-encode).
    if (start <= 0.05 && end >= duration - 0.05) {
      onDone(file);
      return;
    }
    setBusy(true);
    setError(null);
    setProgress(0);
    try {
      const trimmed = await trimVideoFile(file, start, end, {
        onProgress: (r) => setProgress(Math.round(r * 100)),
      });
      onDone(trimmed);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Trim failed on this device. Use the full video, or re-record a shorter clip.",
      );
      setBusy(false);
    }
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[85] flex flex-col bg-black text-white">
      <div className="flex items-center justify-between gap-2 px-3 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="rounded-full bg-white/15 px-3 py-1.5 text-sm font-semibold disabled:opacity-40"
        >
          Cancel
        </button>
        <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/85">
          <Scissors className="h-3.5 w-3.5" aria-hidden />
          Trim video
        </p>
        <button
          type="button"
          onClick={() => onDone(file)}
          disabled={busy}
          className="rounded-full bg-white/15 px-3 py-1.5 text-sm font-semibold disabled:opacity-40"
        >
          Keep full
        </button>
      </div>

      <div className="relative min-h-0 flex-1 bg-stone-950">
        <video
          ref={videoRef}
          src={url}
          playsInline
          className="absolute inset-0 h-full w-full object-contain"
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0 && duration <= 0) {
              setDuration(d);
              setEnd(d);
              setLoadingMeta(false);
            }
          }}
        />
        {(loadingMeta || busy) && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/40">
            <Loader2 className="h-8 w-8 animate-spin text-white/80" aria-hidden />
            <p className="text-xs text-white/80">
              {busy ? `Trimming… ${progress}%` : "Loading video…"}
            </p>
          </div>
        )}
      </div>

      <div className="space-y-3 px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3">
        <div className="flex items-center justify-between text-[11px] tabular-nums text-white/70">
          <span>Start {formatTrimTime(start)}</span>
          <span>Clip {formatTrimTime(clipLen)}</span>
          <span>End {formatTrimTime(end)}</span>
        </div>

        <label className="block">
          <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-white/50">
            Start
          </span>
          <input
            type="range"
            min={0}
            max={Math.max(0.1, duration)}
            step={0.1}
            value={start}
            disabled={!duration || busy}
            onChange={(e) => {
              const next = Number(e.target.value);
              setStart(Math.min(next, end - 0.2));
              const v = videoRef.current;
              if (v) v.currentTime = next;
            }}
            className="w-full accent-[#FFA500]"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-white/50">
            End
          </span>
          <input
            type="range"
            min={0}
            max={Math.max(0.1, duration)}
            step={0.1}
            value={end}
            disabled={!duration || busy}
            onChange={(e) => {
              const next = Number(e.target.value);
              setEnd(Math.max(next, start + 0.2));
            }}
            className="w-full accent-[#FFA500]"
          />
        </label>

        <p className="text-center text-[10px] text-white/45">
          Playhead {formatTrimTime(current)} · drag start/end then Use clip
        </p>

        {error && <p className="text-center text-xs text-red-300">{error}</p>}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void previewClip()}
            disabled={!duration || busy}
            className="flex-1 rounded-xl bg-white/15 py-3 text-sm font-bold disabled:opacity-40"
          >
            Preview
          </button>
          <button
            type="button"
            onClick={() => void apply()}
            disabled={!duration || busy || clipLen < 0.2}
            className="flex-[1.4] rounded-xl bg-[#FFA500] py-3 text-sm font-bold text-white disabled:opacity-40"
          >
            {busy ? "Trimming…" : "Use clip"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
