/** Client-side video trim via ffmpeg.wasm (loaded on demand from CDN). */

import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile, toBlobURL } from "@ffmpeg/util";

let ffmpegPromise: Promise<FFmpeg> | null = null;

async function getFfmpeg(): Promise<FFmpeg> {
  if (!ffmpegPromise) {
    ffmpegPromise = (async () => {
      const ffmpeg = new FFmpeg();
      // Single-thread core — works without COOP/COEP headers on Vercel.
      const base = "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm";
      await ffmpeg.load({
        coreURL: await toBlobURL(`${base}/ffmpeg-core.js`, "text/javascript"),
        wasmURL: await toBlobURL(`${base}/ffmpeg-core.wasm`, "application/wasm"),
      });
      return ffmpeg;
    })();
  }
  try {
    return await ffmpegPromise;
  } catch (err) {
    ffmpegPromise = null;
    throw err;
  }
}

function inputExtFor(file: File): string {
  const type = (file.type || "").toLowerCase();
  const name = file.name.toLowerCase();
  if (type.includes("webm") || name.endsWith(".webm")) return "webm";
  if (type.includes("quicktime") || name.endsWith(".mov")) return "mov";
  if (type.includes("mp4") || name.endsWith(".mp4") || name.endsWith(".m4v")) return "mp4";
  return "mp4";
}

export function formatTrimTime(seconds: number): string {
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  const rem = s - m * 60;
  const whole = Math.floor(rem);
  const tenths = Math.floor((rem - whole) * 10);
  return `${String(m).padStart(2, "0")}:${String(whole).padStart(2, "0")}.${tenths}`;
}

async function execChecked(ffmpeg: FFmpeg, args: string[]): Promise<number> {
  try {
    const code = await ffmpeg.exec(args);
    return typeof code === "number" ? code : 0;
  } catch {
    return 1;
  }
}

async function fileExists(ffmpeg: FFmpeg, name: string): Promise<boolean> {
  try {
    const data = await ffmpeg.readFile(name);
    if (typeof data === "string") return data.length > 0;
    return data.byteLength > 32;
  } catch {
    return false;
  }
}

/**
 * Trim `file` to [startSec, endSec].
 * Tries stream copy first, then re-encodes to MP4 (most reliable for phones).
 */
export async function trimVideoFile(
  file: File,
  startSec: number,
  endSec: number,
  opts?: { onProgress?: (ratio: number) => void },
): Promise<File> {
  const start = Math.max(0, startSec);
  const end = Math.max(start + 0.2, endSec);
  const duration = end - start;
  const inExt = inputExtFor(file);
  const ffmpeg = await getFfmpeg();

  const onProgress = ({ progress }: { progress: number }) => {
    if (typeof progress === "number" && Number.isFinite(progress)) {
      opts?.onProgress?.(Math.min(1, Math.max(0, progress)));
    }
  };
  ffmpeg.on("progress", onProgress);

  const input = `in.${inExt}`;
  const outCopy = `out-copy.${inExt === "webm" ? "webm" : "mp4"}`;
  const outEnc = "out-enc.mp4";

  try {
    await ffmpeg.writeFile(input, await fetchFile(file));

    // 1) Fast stream-copy (keyframe-aligned). ffmpeg.wasm returns an exit code — it often does not throw.
    const copyCode = await execChecked(ffmpeg, [
      "-ss",
      start.toFixed(3),
      "-i",
      input,
      "-t",
      duration.toFixed(3),
      "-c",
      "copy",
      "-avoid_negative_ts",
      "make_zero",
      "-y",
      outCopy,
    ]);

    if (copyCode === 0 && (await fileExists(ffmpeg, outCopy))) {
      const data = await ffmpeg.readFile(outCopy);
      const bytes = data instanceof Uint8Array ? data : new TextEncoder().encode(String(data));
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const mime = inExt === "webm" ? "video/webm" : "video/mp4";
      const ext = inExt === "webm" ? "webm" : "mp4";
      const base = file.name.replace(/\.[^.]+$/, "") || "game-plan";
      return new File([copy.buffer], `${base}-trim.${ext}`, { type: mime, lastModified: Date.now() });
    }

    await ffmpeg.deleteFile(outCopy).catch(() => undefined);

    // 2) Re-encode to H.264 MP4 — works for WebM/MOV/fragmented MP4 from phone recorders.
    opts?.onProgress?.(0.05);
    const encCode = await execChecked(ffmpeg, [
      "-ss",
      start.toFixed(3),
      "-i",
      input,
      "-t",
      duration.toFixed(3),
      "-c:v",
      "libx264",
      "-preset",
      "ultrafast",
      "-crf",
      "28",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-ac",
      "2",
      "-ar",
      "44100",
      "-movflags",
      "+faststart",
      "-y",
      outEnc,
    ]);

    if (encCode !== 0 || !(await fileExists(ffmpeg, outEnc))) {
      // 3) Last resort: video-only (drop broken audio tracks from some recorders).
      await ffmpeg.deleteFile(outEnc).catch(() => undefined);
      const videoOnly = await execChecked(ffmpeg, [
        "-ss",
        start.toFixed(3),
        "-i",
        input,
        "-t",
        duration.toFixed(3),
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        "-crf",
        "28",
        "-pix_fmt",
        "yuv420p",
        "-an",
        "-movflags",
        "+faststart",
        "-y",
        outEnc,
      ]);
      if (videoOnly !== 0 || !(await fileExists(ffmpeg, outEnc))) {
        throw new Error("Trim failed on this device. Use Keep full, or re-record a shorter clip.");
      }
    }

    const data = await ffmpeg.readFile(outEnc);
    const bytes = data instanceof Uint8Array ? data : new TextEncoder().encode(String(data));
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const base = file.name.replace(/\.[^.]+$/, "") || "game-plan";
    return new File([copy.buffer], `${base}-trim.mp4`, {
      type: "video/mp4",
      lastModified: Date.now(),
    });
  } finally {
    await ffmpeg.deleteFile(input).catch(() => undefined);
    await ffmpeg.deleteFile(outCopy).catch(() => undefined);
    await ffmpeg.deleteFile(outEnc).catch(() => undefined);
  }
}

/**
 * Read duration. iOS MediaRecorder blobs often report Infinity until seeked.
 */
export async function readVideoDuration(file: File): Promise<number> {
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement("video");
    video.preload = "auto";
    video.muted = true;
    video.playsInline = true;
    video.setAttribute("playsinline", "true");
    video.src = url;

    await new Promise<void>((resolve, reject) => {
      const fail = () => reject(new Error("Couldn't read video length."));
      video.addEventListener("loadedmetadata", () => resolve(), { once: true });
      video.addEventListener("error", fail, { once: true });
    });

    let d = video.duration;
    if (Number.isFinite(d) && d > 0) return d;

    // iOS / Safari: seek far ahead so the browser resolves a real duration.
    await new Promise<void>((resolve) => {
      const done = () => resolve();
      video.addEventListener("seeked", done, { once: true });
      video.addEventListener("timeupdate", done, { once: true });
      try {
        video.currentTime = 1e10;
      } catch {
        resolve();
      }
      window.setTimeout(done, 1500);
    });

    d = video.duration;
    if ((!Number.isFinite(d) || d <= 0) && video.seekable.length > 0) {
      d = video.seekable.end(video.seekable.length - 1);
    }
    if (!Number.isFinite(d) || d <= 0) {
      throw new Error("Couldn't read video length. Try Keep full, or pick the file again.");
    }
    return d;
  } finally {
    URL.revokeObjectURL(url);
  }
}
