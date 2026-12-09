"use client";

import { useState } from "react";
import { Play, Video } from "lucide-react";

const PLAYER = "Sam Lee";

type Step = "write" | "home" | "upload" | "coach";

const STEPS: { id: Step; label: string }[] = [
  { id: "write", label: "After the lesson" },
  { id: "home", label: "Sam's home" },
  { id: "upload", label: "Upload swing" },
  { id: "coach", label: "Before you coach" },
];

export default function LessonJobPreviewPage() {
  const [step, setStep] = useState<Step>("write");
  const [sentence, setSentence] = useState("The club is getting stuck behind you. Film one swing from face-on.");
  const [angle, setAngle] = useState("Face-on");
  const [playerNote, setPlayerNote] = useState("Tried to feel the hands lower.");
  const [uploaded, setUploaded] = useState(false);
  const [notDone, setNotDone] = useState(false);
  const [playing, setPlaying] = useState(false);

  const job = sentence.trim() || "Film one swing from face-on.";

  function sendVideo() {
    setUploaded(true);
    setNotDone(false);
    setPlaying(false);
    setStep("coach");
  }

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-md flex-col bg-stone-50 pb-8">
      <header className="px-4 pt-4">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-stone-400">Sample</p>
        <p className="mt-1 text-2xl font-bold tracking-tight text-stone-900 normal-case">A swing before the next lesson</p>
        <p className="mt-1 text-sm text-stone-500">Nothing here is saved. The last step is the report you see before you coach.</p>
      </header>

      <div className="mt-4 grid grid-cols-4 gap-1 px-4">
        {STEPS.map((item, index) => {
          const on = item.id === step;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setStep(item.id)}
              className={`min-h-11 rounded-xl px-1 text-center text-[11px] font-semibold leading-tight ${
                on ? "bg-[#014421] text-white" : "border border-stone-200 bg-white text-stone-700"
              }`}
            >
              {index + 1}. {item.label}
            </button>
          );
        })}
      </div>

      <div className="space-y-4 px-4 pt-4">
        {step === "write" ? (
          <section className="rounded-2xl border border-stone-200 bg-white px-4 py-4">
            <p className="text-xs font-semibold text-stone-500">End of Sam's lesson</p>
            <p className="mt-1 text-lg font-bold text-stone-900 normal-case">What should Sam film?</p>
            <label className="mt-3 block text-xs font-semibold text-stone-600">
              One sentence
              <textarea
                value={sentence}
                onChange={(event) => setSentence(event.target.value)}
                rows={3}
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm font-normal text-stone-900"
              />
            </label>
            <p className="mt-3 text-xs font-semibold text-stone-600">Which angle</p>
            <div className="mt-1 grid grid-cols-2 gap-2">
              {["Face-on", "Down the line"].map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setAngle(option)}
                  className={`min-h-11 rounded-xl text-sm font-semibold ${
                    angle === option ? "bg-[#014421] text-white" : "border border-stone-200 bg-white text-stone-800"
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setStep("home")}
              className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full bg-[#e57025] px-4 text-sm font-semibold text-[#1a140f]"
            >
              Ask Sam for this swing
            </button>
          </section>
        ) : null}

        {step === "home" ? (
          <PlayerHome job={job} angle={angle} uploaded={uploaded} onFilm={() => setStep("upload")} />
        ) : null}

        {step === "upload" ? (
          <section className="rounded-2xl border border-stone-200 bg-white px-4 py-4">
            <p className="text-xs font-semibold text-stone-500">{angle} swing</p>
            <p className="mt-1 text-lg font-bold text-stone-900 normal-case">Film it on your phone</p>
            <p className="mt-1 text-sm leading-relaxed text-stone-600">{job}</p>
            <div className="mt-4 flex aspect-[3/4] flex-col items-center justify-center rounded-2xl bg-[#101614] text-white">
              <Video className="h-8 w-8 text-[#e57025]" aria-hidden />
              <p className="mt-3 text-sm font-semibold">Sam's {angle.toLowerCase()} swing</p>
              <p className="mt-1 text-xs text-white/70">A real upload would use the phone camera.</p>
            </div>
            <label className="mt-4 block text-xs font-semibold text-stone-600">
              One line, if you want
              <input
                value={playerNote}
                onChange={(event) => setPlayerNote(event.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm font-normal text-stone-900"
              />
            </label>
            <button
              type="button"
              onClick={sendVideo}
              className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full bg-[#e57025] px-4 text-sm font-semibold text-[#1a140f]"
            >
              Add this swing to the report
            </button>
          </section>
        ) : null}

        {step === "coach" ? (
          <CoachReport
            job={job}
            angle={angle}
            playerNote={playerNote}
            uploaded={uploaded}
            notDone={notDone}
            playing={playing}
            onPlay={() => setPlaying((value) => !value)}
            onToggle={() => setNotDone((value) => !value)}
          />
        ) : null}
      </div>
    </div>
  );
}

function PlayerHome({
  job,
  angle,
  uploaded,
  onFilm,
}: {
  job: string;
  angle: string;
  uploaded: boolean;
  onFilm: () => void;
}) {
  return (
    <div className="space-y-4">
      <div className="px-1">
        <p className="text-xs text-stone-400">Welcome back,</p>
        <p className="text-xl font-bold text-stone-900">{PLAYER}</p>
      </div>
      <section className="rounded-2xl border border-[#014421]/20 bg-white px-4 py-4 shadow-sm">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#e57025]">From your last lesson</p>
        <p className="mt-2 text-base font-semibold leading-snug text-stone-900">{job}</p>
        {uploaded ? (
          <p className="mt-3 text-sm font-semibold text-[#014421]">Swing sent. Blake watches it before your next lesson.</p>
        ) : (
          <>
            <p className="mt-3 text-sm text-stone-600">{angle} · one swing</p>
            <button
              type="button"
              onClick={onFilm}
              className="mt-3 inline-flex min-h-11 items-center justify-center rounded-full bg-[#e57025] px-4 text-sm font-semibold text-[#1a140f]"
            >
              Film this swing
            </button>
          </>
        )}
      </section>
      <div className="grid grid-cols-2 gap-3 opacity-45">
        <div className="rounded-xl bg-[#FFA500] py-3.5 text-center text-sm font-semibold text-white">Log Round</div>
        <div className="rounded-xl bg-[#FFA500] py-3.5 text-center text-sm font-semibold text-white">Practice</div>
      </div>
    </div>
  );
}

function CoachReport({
  job,
  angle,
  playerNote,
  uploaded,
  notDone,
  playing,
  onPlay,
  onToggle,
}: {
  job: string;
  angle: string;
  playerNote: string;
  uploaded: boolean;
  notDone: boolean;
  playing: boolean;
  onPlay: () => void;
  onToggle: () => void;
}) {
  const missing = uploaded ? notDone : true;
  return (
    <section className="rounded-2xl border border-stone-200 bg-white px-4 py-4">
      <p className="text-xs font-semibold text-stone-500">Before you coach · {PLAYER}</p>
      <p className="mt-1 text-lg font-bold text-stone-900 normal-case">{missing ? "No swing yet" : `${angle} swing`}</p>
      {missing ? (
        <p className="mt-3 text-sm leading-relaxed text-stone-600">
          Sam has not sent a video. Ask for one {angle.toLowerCase()} swing, or film it together before you start.
        </p>
      ) : (
        <>
          <button
            type="button"
            onClick={onPlay}
            className="relative mt-3 flex aspect-video w-full items-center justify-center overflow-hidden rounded-2xl bg-[#101614] text-white"
          >
            <span className="absolute inset-x-0 bottom-0 h-1 bg-[#e57025]" />
            {playing ? (
              <p className="px-6 text-center text-sm font-semibold">Playing Sam's {angle.toLowerCase()} swing</p>
            ) : (
              <span className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-white bg-black/40">
                <Play className="ml-0.5 h-5 w-5 fill-white text-white" aria-hidden />
              </span>
            )}
          </button>
          <p className="mt-3 text-sm leading-relaxed text-stone-700">{job}</p>
          {playerNote.trim() ? <p className="mt-2 text-sm text-stone-600">Sam wrote: {playerNote.trim()}</p> : null}
          <p className="mt-3 text-sm font-semibold text-stone-900">Watch the hands through the ball. That is the piece you set last time.</p>
        </>
      )}
      {uploaded ? (
        <button type="button" onClick={onToggle} className="mt-4 text-xs font-semibold text-[#014421]">
          {notDone ? "Show the swing Sam sent" : "Show this if no swing has arrived"}
        </button>
      ) : (
        <p className="mt-4 text-xs text-stone-400">Send the swing as Sam and it shows up here.</p>
      )}
    </section>
  );
}
