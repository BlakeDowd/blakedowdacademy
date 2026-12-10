"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Camera, ClipboardList, Loader2, Plus, Scissors, SwitchCamera, Video, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  MAX_VIDEOS_PER_POST,
  createPost,
  fetchGamePlans,
  formatVideoLimit,
  isLikelyVideoFile,
  maxVideoBytes,
  uploadCoachingVideo,
  type CoachingPost,
  type CoachingVideoRef,
} from "@/lib/coachingFeed";
import { GamePlanRow, lessonDate } from "@/components/coaching/CoachingPostCard";
import { GamePlanVideoTrim } from "@/components/coaching/GamePlanVideoTrim";
import {
  openGamePlanCamera,
  recorderSupported,
  startGamePlanRecorder,
  type GamePlanRecorderHandle,
} from "@/lib/gamePlanCamera";
import { holdScreenAwake } from "@/lib/holdScreenAwake";
import { useWakeLock } from "@/hooks/useWakeLock";

const VIDEO_ACCEPT = "video/mp4,video/quicktime,video/webm,.mp4,.mov,.m4v,.webm";
const PLANS_SHOWN = 5;

function sizeLabel(bytes: number): string {
  return bytes >= 1024 * 1024 * 1024
    ? `${(bytes / 1024 / 1024 / 1024).toFixed(1)} GB`
    : `${Math.max(1, Math.round(bytes / 1024 / 1024))} MB`;
}

/** In-app recorder: wide scene, no phone subject-lock, ~1080p bitrate. Then optional trim. */
function GamePlanRecorder({
  onCaptured,
  onClose,
}: {
  onCaptured: (file: File) => void;
  onClose: () => void;
}) {
  const [trimFile, setTrimFile] = useState<File | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<GamePlanRecorderHandle | null>(null);
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [ready, setReady] = useState(false);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stopTracks = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const attach = useCallback(async (nextFacing: "environment" | "user") => {
    setReady(false);
    setError(null);
    stopTracks();
    try {
      const stream = await openGamePlanCamera(nextFacing);
      streamRef.current = stream;
      const v = videoRef.current;
      if (v) {
        v.srcObject = stream;
        v.muted = true;
        v.playsInline = true;
        v.setAttribute("playsinline", "true");
        await v.play().catch(() => undefined);
      }
      setReady(true);
    } catch {
      setError("Couldn't open the camera. Allow camera + mic, or choose a file instead.");
    }
  }, [stopTracks]);

  useEffect(() => {
    void attach(facing);
    return () => {
      recorderRef.current = null;
      stopTracks();
    };
    // Only on mount / unmount — facing changes go through flip().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!recording) return;
    const started = Date.now();
    const id = window.setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 250);
    return () => window.clearInterval(id);
  }, [recording]);

  const flip = async () => {
    if (recording || busy) return;
    const next = facing === "environment" ? "user" : "environment";
    setFacing(next);
    await attach(next);
  };

  const start = () => {
    if (!streamRef.current || recording || busy) return;
    try {
      recorderRef.current = startGamePlanRecorder(streamRef.current);
      setElapsed(0);
      setRecording(true);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't start recording.");
    }
  };

  const stop = async () => {
    if (!recorderRef.current || busy) return;
    setBusy(true);
    try {
      const file = await recorderRef.current.stop();
      recorderRef.current = null;
      setRecording(false);
      stopTracks();
      setBusy(false);
      setTrimFile(file);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save the recording.");
      setBusy(false);
    }
  };

  if (trimFile) {
    return (
      <GamePlanVideoTrim
        file={trimFile}
        onCancel={() => {
          // Back to the camera so they can re-record — don’t dump the whole flow.
          setTrimFile(null);
        }}
        onDone={(next) => {
          onCaptured(next);
          onClose();
        }}
      />
    );
  }

  const cancel = () => {
    if (recording && recorderRef.current) {
      void recorderRef.current.stop().catch(() => undefined);
      recorderRef.current = null;
    }
    setRecording(false);
    stopTracks();
    onClose();
  };

  const mm = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const ss = String(elapsed % 60).padStart(2, "0");

  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[80] flex flex-col bg-black text-white">
      <div className="flex items-center justify-between gap-2 px-3 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <button
          type="button"
          onClick={cancel}
          disabled={busy}
          className="rounded-full bg-white/15 px-3 py-1.5 text-sm font-semibold"
        >
          Cancel
        </button>
        <p className="text-center text-xs font-medium text-white/80">
          {recording ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
              {mm}:{ss}
            </span>
          ) : (
            "Wide shot — camera won’t lock on a person"
          )}
        </p>
        <button
          type="button"
          onClick={() => void flip()}
          disabled={recording || busy || !ready}
          className="rounded-full bg-white/15 p-2 disabled:opacity-40"
          aria-label="Flip camera"
        >
          <SwitchCamera className="h-5 w-5" aria-hidden />
        </button>
      </div>

      <div className="relative min-h-0 flex-1 bg-stone-950">
        <video
          ref={videoRef}
          muted
          playsInline
          className="absolute inset-0 h-full w-full object-contain"
        />
        {!ready && !error && (
          <div className="absolute inset-0 flex items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-white/70" aria-hidden />
          </div>
        )}
        {error && (
          <div className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-red-200">
            {error}
          </div>
        )}
      </div>

      <div className="flex items-center justify-center gap-6 px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
        {recording ? (
          <button
            type="button"
            onClick={() => void stop()}
            disabled={busy}
            className="flex h-16 w-16 items-center justify-center rounded-full border-4 border-white bg-red-600 disabled:opacity-50"
            aria-label="Stop recording"
          >
            {busy ? <Loader2 className="h-6 w-6 animate-spin" aria-hidden /> : <span className="h-6 w-6 rounded-sm bg-white" />}
          </button>
        ) : (
          <button
            type="button"
            onClick={start}
            disabled={!ready || busy}
            className="flex h-16 w-16 items-center justify-center rounded-full border-4 border-white bg-red-500 disabled:opacity-40"
            aria-label="Start recording"
          >
            <span className="h-12 w-12 rounded-full bg-red-500" />
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** Coach-only form: one long lesson video (plus optional extras) and the key points in writing. */
function GamePlanForm({
  studentId,
  studentName,
  authorId,
  onPosted,
  onCancel,
}: {
  studentId: string;
  studentName: string;
  authorId: string;
  onPosted: () => void;
  onCancel: () => void;
}) {
  const [videos, setVideos] = useState<File[]>([]);
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState<{ index: number; percent: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [canRecord, setCanRecord] = useState(false);
  const [trimTarget, setTrimTarget] = useState<{ file: File; replaceIndex: number | null } | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const limit = maxVideoBytes(true);
  useWakeLock(sending);

  useEffect(() => {
    setCanRecord(recorderSupported());
  }, []);

  const addVideo = (file: File, replaceIndex: number | null = null) => {
    if (file.size > limit) {
      setError(`Recording is too large (max ${formatVideoLimit(limit)}).`);
      return;
    }
    setError(null);
    setVideos((prev) => {
      if (replaceIndex != null && replaceIndex >= 0 && replaceIndex < prev.length) {
        const next = [...prev];
        next[replaceIndex] = file;
        return next;
      }
      return [...prev, file].slice(0, MAX_VIDEOS_PER_POST);
    });
  };

  const pick = (files: FileList | null) => {
    if (!files) return;
    const picked = [...files];
    const ok = picked.filter((f) => isLikelyVideoFile(f) && f.size <= limit);
    if (ok.length < picked.length) setError(`Some files were skipped: videos only, up to ${formatVideoLimit(limit)} each.`);
    else setError(null);
    // First picked file opens trim; extras are added as-is.
    const [first, ...rest] = ok;
    if (first) setTrimTarget({ file: first, replaceIndex: null });
    if (rest.length) setVideos((prev) => [...prev, ...rest].slice(0, MAX_VIDEOS_PER_POST));
  };

  const addRecorded = (file: File) => {
    addVideo(file);
  };

  const post = async () => {
    if (!videos.length && !notes.trim()) {
      setError("Add a video or write what to work on.");
      return;
    }
    setSending(true);
    setError(null);
    const release = videos.length ? await holdScreenAwake() : () => undefined;
    const uploaded: CoachingVideoRef[] = [];
    const planTitle = title.trim() || "Game plan";
    try {
      for (let i = 0; i < videos.length; i++) {
        setProgress({ index: i, percent: 0 });
        const v = await uploadCoachingVideo(videos[i]!, {
          title: `${studentName} · ${planTitle} · ${new Date().toLocaleDateString()}${videos.length > 1 ? ` (${i + 1})` : ""}`,
          kind: "game_plan",
          onProgress: (percent) => setProgress({ index: i, percent }),
        });
        uploaded.push({ bunny_video_id: v.videoId, storage_path: null });
      }
      const [first, ...extras] = uploaded;
      await createPost(createClient(), {
        studentId,
        authorId,
        title: planTitle,
        body: notes,
        bunnyVideoId: first?.bunny_video_id ?? null,
        storagePath: first?.storage_path ?? null,
        extraVideos: extras,
        isGamePlan: true,
      });
      onPosted();
    } catch (err) {
      setError(
        `${err instanceof Error ? err.message : "Upload failed."}${
          uploaded.length
            ? ` ${uploaded.length} of ${videos.length} videos had uploaded — tap Post again and those won't re-upload.`
            : ""
        }`,
      );
    } finally {
      release();
      setSending(false);
      setProgress(null);
    }
  };

  return (
    <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-3">
      <input
        ref={inputRef}
        type="file"
        accept={VIDEO_ACCEPT}
        multiple
        className="hidden"
        onChange={(e) => {
          pick(e.target.files);
          e.target.value = "";
        }}
      />
      {recording && (
        <GamePlanRecorder onCaptured={addRecorded} onClose={() => setRecording(false)} />
      )}
      {trimTarget && (
        <GamePlanVideoTrim
          file={trimTarget.file}
          onCancel={() => {
            // New file cancelled before add — drop it; replace cancel keeps original.
            if (trimTarget.replaceIndex == null) {
              /* nothing queued yet */
            }
            setTrimTarget(null);
          }}
          onDone={(next) => {
            addVideo(next, trimTarget.replaceIndex);
            setTrimTarget(null);
          }}
        />
      )}
      {videos.length === 0 ? (
        <div className="space-y-2">
          {canRecord && (
            <button
              type="button"
              onClick={() => setRecording(true)}
              disabled={sending}
              className="flex w-full flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-[#014421]/30 bg-[#014421]/5 px-4 py-6 text-[#014421] hover:bg-[#014421]/10"
            >
              <Camera className="h-6 w-6" aria-hidden />
              <span className="text-sm font-bold">Record end-of-lesson video</span>
              <span className="text-[11px] text-stone-500">1080p · won’t lock onto a person</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={sending}
            className={`flex w-full flex-col items-center justify-center gap-1 rounded-2xl border border-stone-200 bg-stone-50 px-4 ${
              canRecord ? "py-3" : "border-dashed border-[#014421]/30 bg-[#014421]/5 py-6 text-[#014421]"
            } text-stone-700 hover:bg-stone-100`}
          >
            <Video className={`h-5 w-5 ${canRecord ? "text-stone-500" : "h-6 w-6 text-[#014421]"}`} aria-hidden />
            <span className={`font-bold ${canRecord ? "text-xs" : "text-sm text-[#014421]"}`}>
              {canRecord ? "Or choose a video from files" : "Choose your end-of-lesson video"}
            </span>
            {!canRecord && (
              <span className="text-[11px] text-stone-500">Long videos are fine, up to {formatVideoLimit(limit)}</span>
            )}
          </button>
        </div>
      ) : (
        <ul className="space-y-1.5">
          {videos.map((f, i) => (
            <li key={`${f.name}-${f.size}-${i}`} className="flex items-center gap-2 rounded-xl bg-stone-50 px-3 py-2">
              <Video className="h-4 w-4 shrink-0 text-[#014421]" aria-hidden />
              <span className="min-w-0 flex-1 truncate text-xs font-medium text-stone-700">{f.name}</span>
              <span className="shrink-0 text-[11px] text-stone-500">
                {progress && sending
                  ? i < progress.index
                    ? "Uploaded"
                    : i === progress.index
                      ? `${progress.percent}%`
                      : "Waiting"
                  : sizeLabel(f.size)}
              </span>
              {!sending && (
                <>
                  <button
                    type="button"
                    onClick={() => setTrimTarget({ file: f, replaceIndex: i })}
                    className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-1 text-[11px] font-semibold text-[#014421] hover:bg-[#014421]/10"
                    aria-label={`Trim ${f.name}`}
                  >
                    <Scissors className="h-3.5 w-3.5" aria-hidden />
                    Trim
                  </button>
                  <button
                    type="button"
                    onClick={() => setVideos((prev) => prev.filter((_, j) => j !== i))}
                    className="rounded-full p-1 text-stone-400 hover:bg-stone-200 hover:text-stone-700"
                    aria-label={`Remove ${f.name}`}
                  >
                    <X className="h-3.5 w-3.5" aria-hidden />
                  </button>
                </>
              )}
            </li>
          ))}
          {!sending && videos.length < MAX_VIDEOS_PER_POST && (
            <li className="flex flex-wrap gap-3 px-1">
              {canRecord && (
                <button
                  type="button"
                  onClick={() => setRecording(true)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#014421]"
                >
                  <Camera className="h-3.5 w-3.5" aria-hidden />
                  Record another
                </button>
              )}
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#014421]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden />
                Add from files
              </button>
            </li>
          )}
        </ul>
      )}

      <label className="block">
        <span className="mb-1 block text-xs font-semibold text-stone-700">Video title</span>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          disabled={sending}
          maxLength={80}
          placeholder="e.g. Grip and takeaway"
          className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm text-stone-900 placeholder:text-stone-300 focus:border-[#014421] focus:outline-none focus:ring-1 focus:ring-[#014421]/30"
        />
      </label>

      <label className="block">
        <span className="mb-1 block text-xs font-semibold text-stone-700">Key points to work on</span>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={4}
          disabled={sending}
          placeholder={"e.g.\n1. Grip: left thumb more right of centre\n2. Feel the club stay outside the hands to waist height"}
          className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm text-stone-900 placeholder:text-stone-300 focus:border-[#014421] focus:outline-none focus:ring-1 focus:ring-[#014421]/30"
        />
      </label>

      {sending && (
        <div className="space-y-1">
          <div className="h-1.5 overflow-hidden rounded-full bg-stone-100">
            <div
              className="h-full rounded-full bg-[#FFA500] transition-[width]"
              style={{
                width: `${progress ? ((progress.index + progress.percent / 100) / Math.max(1, videos.length)) * 100 : 100}%`,
              }}
            />
          </div>
          <p className="text-[11px] text-stone-500">Keep this screen open until it finishes. Big videos can take a few minutes.</p>
        </div>
      )}
      {error && <p className="text-xs text-red-600">{error}</p>}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => void post()}
          disabled={sending}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#014421] py-3 text-sm font-bold text-white hover:bg-[#013320] disabled:opacity-50"
        >
          {sending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          {sending ? "Uploading…" : "Post game plan"}
        </button>
        {!sending && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl px-4 text-sm font-semibold text-stone-600 hover:bg-stone-100"
          >
            Cancel
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * The coach's latest "what to work on" video and notes, pinned above the coaching feed.
 * Players only see it once there's a plan; coaches can post a new one.
 */
export function GamePlanCard({
  studentId,
  studentName,
  viewerId,
  viewerIsCoach,
  onPosted,
}: {
  studentId: string;
  studentName: string;
  viewerId: string;
  viewerIsCoach: boolean;
  onPosted?: () => void;
}) {
  const [plans, setPlans] = useState<CoachingPost[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(async () => {
    try {
      setPlans(await fetchGamePlans(createClient(), studentId));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't load the game plan.");
    } finally {
      setLoaded(true);
    }
  }, [studentId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!loaded) return null;
  if (!viewerIsCoach && (error || plans.length === 0)) return null;

  const latest = plans[0];
  const shown = showAll ? plans : plans.slice(0, PLANS_SHOWN);
  const firstName = studentName.split(" ")[0] || "the player";

  // Always show for coaches — empty state is the “post a plan” action for the lesson.
  return (
    <section className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-stone-200">
      <div className="relative overflow-hidden bg-gradient-to-br from-[#014421] to-[#0b6b3a] px-4 py-4 text-white">
        <ClipboardList className="absolute -right-3 -top-3 h-24 w-24 text-white opacity-10" aria-hidden />
        <p className="text-xs font-semibold uppercase tracking-wider text-[#FFA500]">Game plan</p>
        <h3 className="mt-0.5 text-xl font-extrabold leading-tight">
          {viewerIsCoach ? `What ${firstName} is working on` : "What to work on"}
        </h3>
        <p className="mt-1 text-xs text-white/75">
          {latest
            ? `${plans.length} game plan${plans.length === 1 ? "" : "s"} · latest ${lessonDate(latest.created_at)}`
            : "Nothing posted yet"}
        </p>
      </div>

      <div className="space-y-3 p-3">
        {error && viewerIsCoach && <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">{error}</p>}

        {latest ? (
          <ul className="space-y-2">
            {shown.map((p) => (
              <li key={p.id}>
                <GamePlanRow plan={p} />
              </li>
            ))}
          </ul>
        ) : (
          !adding &&
          viewerIsCoach &&
          !error && (
            <p className="text-sm text-stone-600">
              Film your end-of-lesson summary and post it here. It stays pinned at the top of {firstName}&apos;s Coaching tab.
            </p>
          )
        )}

        {plans.length > PLANS_SHOWN && (
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="w-full rounded-xl px-1 py-1.5 text-xs font-semibold text-stone-600 hover:text-stone-900"
          >
            {showAll ? "Show fewer" : `Show ${plans.length - PLANS_SHOWN} earlier`}
          </button>
        )}

        {viewerIsCoach && !error &&
          (adding ? (
            <GamePlanForm
              studentId={studentId}
              studentName={studentName}
              authorId={viewerId}
              onCancel={() => setAdding(false)}
              onPosted={() => {
                setAdding(false);
                void load();
                onPosted?.();
              }}
            />
          ) : (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[#014421]/20 py-3 text-sm font-bold text-[#014421] hover:bg-[#014421]/5"
            >
              <Plus className="h-4 w-4" aria-hidden />
              {latest ? "Post a new game plan" : "Post a game plan"}
            </button>
          ))}
      </div>
    </section>
  );
}
