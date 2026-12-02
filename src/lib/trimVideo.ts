/** Client-side video trim via ffmpeg.wasm (loaded on demand from CDN). */

import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile, toBlobURL } from "@ffmpeg/util";

let ffmpegPromise: Promise<FFmpeg> | null = null;

async function getFfmpeg(onLog?: (msg: string) => void): Promise<FFmpeg> {
  if (!ffmpegPromise) {
    ffmpegPromise = (async () => {
      const ffmpeg = new FFmpeg();
      ffmpeg.on("log", ({ message }) => onLog?.(message));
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

function extFor(file: File): { ext: string; mime: string } {
  const type = (file.type || "").toLowerCase();
  const name = file.name.toLowerCase();
  if (type.includes("mp4") || name.endsWith(".mp4") || name.endsWith(".m4v")) {
    return { ext: "mp4", mime: "video/mp4" };
  }
  if (type.includes("quicktime") || name.endsWith(".mov")) {
    return { ext: "mp4", mime: "video/mp4" };
  }
  return { ext: "webm", mime: type.includes("webm") ? type : "video/webm" };
}

export function formatTrimTime(seconds: number): string {
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  const rem = s - m * 60;
  const whole = Math.floor(rem);
  const tenths = Math.floor((rem - whole) * 10);
  return `${String(m).padStart(2, "0")}:${String(whole).padStart(2, "0")}.${tenths}`;
}

/**
 * Trim `file` to [startSec, endSec]. Uses stream copy when possible (fast, keyframe-aligned).
 */
export async function trimVideoFile(
  file: File,
  startSec: number,
  endSec: number,
  opts?: { onProgress?: (ratio: number) => void },
): Promise<File> {
  const start = Math.max(0, startSec);
  const end = Math.max(start + 0.2, endSec);
  const { ext, mime } = extFor(file);
  const ffmpeg = await getFfmpeg();

  ffmpeg.on("progress", ({ progress }) => {
    if (typeof progress === "number" && Number.isFinite(progress)) {
      opts?.onProgress?.(Math.min(1, Math.max(0, progress)));
    }
  });

  const input = `in.${ext}`;
  const output = `out.${ext}`;
  await ffmpeg.writeFile(input, await fetchFile(file));

  // -ss before -i = fast keyframe seek; -to is end timestamp on the timeline.
  const args = [
    "-ss",
    start.toFixed(3),
    "-to",
    end.toFixed(3),
    "-i",
    input,
    "-c",
    "copy",
    "-avoid_negative_ts",
    "make_zero",
    output,
  ];

  try {
    await ffmpeg.exec(args);
  } catch {
    // Some containers reject copy — fall back to a light re-encode.
    await ffmpeg.exec([
      "-ss",
      start.toFixed(3),
      "-to",
      end.toFixed(3),
      "-i",
      input,
      "-c:v",
      ext === "mp4" ? "libx264" : "libvpx",
      "-preset",
      "ultrafast",
      "-crf",
      "28",
      "-c:a",
      ext === "mp4" ? "aac" : "libopus",
      "-b:a",
      "128k",
      "-movflags",
      "+faststart",
      output,
    ]);
  }

  const data = await ffmpeg.readFile(output);
  await ffmpeg.deleteFile(input).catch(() => undefined);
  await ffmpeg.deleteFile(output).catch(() => undefined);

  const bytes = data instanceof Uint8Array ? data : new TextEncoder().encode(String(data));
  // Copy into a plain ArrayBuffer-backed Uint8Array so BlobPart typing is happy.
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mime });
  const base = file.name.replace(/\.[^.]+$/, "") || "game-plan";
  return new File([blob], `${base}-trim.${ext}`, { type: mime, lastModified: Date.now() });
}

export async function readVideoDuration(file: File): Promise<number> {
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement("video");
    video.preload = "metadata";
    video.src = url;
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error("Couldn't read video length."));
    });
    const d = video.duration;
    if (!Number.isFinite(d) || d <= 0) throw new Error("Couldn't read video length.");
    return d;
  } finally {
    URL.revokeObjectURL(url);
  }
}
