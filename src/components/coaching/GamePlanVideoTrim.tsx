"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, Scissors } from "lucide-react";
import { formatTrimTime, readVideoDuration, trimVideoFile } from "@/lib/trimVideo";

const MIN_CLIP = 0.25;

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
  const trackRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<"start" | "end" | null>(null);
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
    setError(null);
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

  const seekVideo = useCallback((t: number) => {
    const v = videoRef.current;
    if (v) v.currentTime = Math.max(0, t);
  }, []);

  const timeFromClientX = useCallback(
    (clientX: number) => {
      const track = trackRef.current;
      if (!track || !(duration > 0)) return 0;
      const rect = track.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / Math.max(1, rect.width)));
      return ratio * duration;
    },
    [duration],
  );

  const onPointerMove = useCallback(
    (clientX: number) => {
      const which = dragRef.current;
      if (!which || !(duration > 0)) return;
      const t = timeFromClientX(clientX);
      if (which === "start") {
        const next = Math.min(t, end - MIN_CLIP);
        const clamped = Math.max(0, next);
        setStart(clamped);
        seekVideo(clamped);
      } else {
        const next = Math.max(t, start + MIN_CLIP);
        const clamped = Math.min(duration, next);
        setEnd(clamped);
        seekVideo(Math.max(start, clamped - 0.05));
      }
    },
    [duration, end, seekVideo, start, timeFromClientX],
  );

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!dragRef.current) return;
      e.preventDefault();
      onPointerMove(e.clientX);
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [onPointerMove]);

  const beginDrag = (which: "start" | "end") => (e: React.PointerEvent) => {
    if (!duration || busy) return;
    e.preventDefault();
    e.stopPropagation();
    dragRef.current = which;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    onPointerMove(e.clientX);
  };

  const clipLen = Math.max(0, end - start);
  const startPct = duration > 0 ? (start / duration) * 100 : 0;
  const endPct = duration > 0 ? (end / duration) * 100 : 100;
  const playPct = duration > 0 ? (Math.min(Math.max(current, start), end) / duration) * 100 : 0;

  const previewClip = async () => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = start;
    await v.play().catch(() => undefined);
  };

  const apply = async () => {
    if (busy) return;
    if (!(duration > 0)) {
      setError("Video length isn’t ready yet. Wait a second, or tap Keep full.");
      return;
    }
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
          : "Trim failed on this device. Use Keep full, or re-record a shorter clip.",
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
          muted={false}
          preload="auto"
          className="absolute inset-0 h-full w-full object-contain"
          onLoadedMetadata={(e) => {
            const el = e.currentTarget;
            const d = el.duration;
            if (Number.isFinite(d) && d > 0 && duration <= 0) {
              setDuration(d);
              setEnd(d);
              setLoadingMeta(false);
              setError(null);
              return;
            }
            if ((!Number.isFinite(d) || d <= 0) && duration <= 0) {
              const resolve = () => {
                let next = el.duration;
                if ((!Number.isFinite(next) || next <= 0) && el.seekable.length > 0) {
                  next = el.seekable.end(el.seekable.length - 1);
                }
                if (Number.isFinite(next) && next > 0) {
                  setDuration(next);
                  setEnd(next);
                  setLoadingMeta(false);
                  setError(null);
                  el.currentTime = 0;
                }
              };
              el.addEventListener("seeked", resolve, { once: true });
              try {
                el.currentTime = 1e10;
              } catch {
                /* ignore */
              }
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
          <span>{formatTrimTime(start)}</span>
          <span className="font-semibold text-[#FFC966]">{formatTrimTime(clipLen)}</span>
          <span>{formatTrimTime(end || duration)}</span>
        </div>

        <div
          ref={trackRef}
          className={`relative h-14 touch-none select-none rounded-xl bg-white/10 ${
            !duration || busy ? "opacity-40" : ""
          }`}
          aria-label="Trim range"
        >
          {/* Dimmed outsides */}
          <div
            className="pointer-events-none absolute inset-y-0 left-0 rounded-l-xl bg-black/55"
            style={{ width: `${startPct}%` }}
          />
          <div
            className="pointer-events-none absolute inset-y-0 right-0 rounded-r-xl bg-black/55"
            style={{ width: `${Math.max(0, 100 - endPct)}%` }}
          />
          {/* Selected clip */}
          <div
            className="pointer-events-none absolute inset-y-1 rounded-md border-2 border-[#FFA500] bg-[#FFA500]/25"
            style={{ left: `${startPct}%`, width: `${Math.max(0, endPct - startPct)}%` }}
          />
          {/* Playhead */}
          {duration > 0 && (
            <div
              className="pointer-events-none absolute top-1 bottom-1 z-[1] w-0.5 bg-white"
              style={{ left: `calc(${playPct}% - 1px)` }}
            />
          )}

          {/* Left handle */}
          <button
            type="button"
            aria-label="Drag start"
            disabled={!duration || busy}
            onPointerDown={beginDrag("start")}
            className="absolute top-0 z-[2] flex h-full w-8 -translate-x-1/2 touch-none items-center justify-center disabled:pointer-events-none"
            style={{ left: `${startPct}%` }}
          >
            <span className="flex h-12 w-5 items-center justify-center rounded-md bg-[#FFA500] shadow-md">
              <span className="h-5 w-0.5 rounded-full bg-white/90" />
              <span className="ml-0.5 h-5 w-0.5 rounded-full bg-white/90" />
            </span>
          </button>

          {/* Right handle */}
          <button
            type="button"
            aria-label="Drag end"
            disabled={!duration || busy}
            onPointerDown={beginDrag("end")}
            className="absolute top-0 z-[2] flex h-full w-8 -translate-x-1/2 touch-none items-center justify-center disabled:pointer-events-none"
            style={{ left: `${endPct}%` }}
          >
            <span className="flex h-12 w-5 items-center justify-center rounded-md bg-[#FFA500] shadow-md">
              <span className="h-5 w-0.5 rounded-full bg-white/90" />
              <span className="ml-0.5 h-5 w-0.5 rounded-full bg-white/90" />
            </span>
          </button>
        </div>

        <p className="text-center text-[11px] text-white/55">
          Drag the orange handles on either side to crop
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
            disabled={!duration || busy || clipLen < MIN_CLIP}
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
