"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";

type Lesson = {
  id: string;
  module_id: string;
  title: string;
  position: number;
  content_type: string | null;
  content: Record<string, unknown> | null;
};
type Module = { id: string; title: string; position: number };
type Assignment = { id: string; title: string; instructions: string; due_at: string | null; max_score: number };
type Props = {
  courseId: string;
  courseTitle: string;
  modules: Module[];
  lessons: Lesson[];
  completedLessonIds: string[];
  initialLessonId?: string;
  lessonPositions: Record<string, number>;
  assignments: Assignment[];
};

function getVideoSource(content: Record<string, unknown> | null) {
  const raw = typeof content?.videoUrl === "string" ? content.videoUrl.trim() :
    typeof content?.video_url === "string" ? content.video_url.trim() :
    typeof content?.embedUrl === "string" ? content.embedUrl.trim() : "";
  if (!raw) return { kind: "none" as const, src: "" };
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return { kind: "invalid" as const, src: "" };
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    const youtubeId = host === "youtu.be" ? url.pathname.slice(1) :
      ["youtube.com", "m.youtube.com", "youtube-nocookie.com"].includes(host)
        ? (url.searchParams.get("v") || url.pathname.match(/\/(?:embed|shorts|live)\/([^/?]+)/)?.[1] || "")
        : "";
    if (youtubeId && /^[\w-]{6,20}$/.test(youtubeId)) {
      return { kind: "embed" as const, src: `https://www.youtube-nocookie.com/embed/${youtubeId}?rel=0&modestbranding=1&playsinline=1` };
    }
    if (host === "vimeo.com" || host === "player.vimeo.com") {
      const id = url.pathname.split("/").filter(Boolean).pop() || "";
      if (/^\d+$/.test(id)) return { kind: "embed" as const, src: `https://player.vimeo.com/video/${id}?dnt=1&title=0&byline=0` };
    }
    if (["drive.google.com", "docs.google.com"].includes(host)) {
      const id = url.pathname.match(/\/file\/d\/([^/]+)/)?.[1] || url.searchParams.get("id");
      if (id) return { kind: "embed" as const, src: `https://drive.google.com/file/d/${id}/preview` };
    }
    if (/\.(mp4|webm|ogg|m4v|mov|m3u8)(?:$)/i.test(url.pathname)) {
      return { kind: "file" as const, src: url.toString() };
    }
    if (host === "player.dailymotion.com" || host === "www.dailymotion.com" || host === "dailymotion.com") {
      const id = url.pathname.match(/video\/([^_/?]+)/)?.[1];
      if (id) return { kind: "embed" as const, src: `https://www.dailymotion.com/embed/video/${id}` };
    }
    return { kind: "unsupported" as const, src: "" };
  } catch {
    return { kind: "invalid" as const, src: "" };
  }
}

function formatDuration(value: unknown) {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return "";
  const minutes = Math.round(value);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export default function SparkLearningStudio({
  courseId, courseTitle, modules, lessons, completedLessonIds, initialLessonId, lessonPositions, assignments,
}: Props) {
  const [activeId, setActiveId] = useState(initialLessonId && lessons.some(l => l.id === initialLessonId) ? initialLessonId : lessons[0]?.id || "");
  const [showPlaylist, setShowPlaylist] = useState(true);
  const [showNotes, setShowNotes] = useState(false);
  const [studyTab, setStudyTab] = useState<"transcript" | "resources" | "assignments" | "spark-ai">("transcript");
  const [aiQuestion, setAiQuestion] = useState("");
  const [aiAnswer, setAiAnswer] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState("");
  const [aiConversationId, setAiConversationId] = useState("");
  const [search, setSearch] = useState("");
  const [completed, setCompleted] = useState(() => new Set(completedLessonIds));
  const [videoError, setVideoError] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"saved" | "saving" | "idle">("idle");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastSavedAt = useRef(0);
  const active = lessons.find(l => l.id === activeId) || lessons[0];
  const index = active ? lessons.findIndex(l => l.id === active.id) : -1;
  const next = index >= 0 ? lessons[index + 1] : undefined;
  const previous = index > 0 ? lessons[index - 1] : undefined;
  const content = active?.content || {};
  const video = useMemo(() => getVideoSource(content), [active?.id, content]);
  const body = typeof content.text === "string" ? content.text : typeof content.description === "string" ? content.description : "";
  const notes = typeof content.notes === "string" ? content.notes : "";
  const transcript = typeof content.transcript === "string" ? content.transcript : typeof content.transcriptText === "string" ? content.transcriptText : "";
  const rawResources = Array.isArray(content.resources) ? content.resources : Array.isArray(content.attachments) ? content.attachments : [];
  const resources = rawResources.map((item, index) => {
    if (!item || typeof item !== "object") return null;
    const resource = item as Record<string, unknown>;
    const url = typeof resource.url === "string" ? resource.url : typeof resource.href === "string" ? resource.href : "";
    try { const parsed = new URL(url); if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null; return { title: typeof resource.title === "string" ? resource.title : `Learning resource ${index + 1}`, url: parsed.toString(), type: typeof resource.type === "string" ? resource.type : "Resource" }; } catch { return null; }
  }).filter((item): item is { title: string; url: string; type: string } => Boolean(item));
  const progress = lessons.length ? Math.round((completed.size / lessons.length) * 100) : 0;
  const filteredModules = modules.map(module => ({
    ...module,
    lessons: lessons.filter(lesson => lesson.module_id === module.id && lesson.title.toLowerCase().includes(search.toLowerCase())),
  })).filter(module => module.lessons.length > 0);

  async function savePlaybackPosition(force = false) {
    const player = videoRef.current;
    if (!active || !player || !Number.isFinite(player.currentTime)) return;
    const seconds = Math.floor(player.currentTime);
    if (seconds < 1 || (!force && seconds - lastSavedAt.current < 15)) return;
    lastSavedAt.current = seconds;
    setSaveStatus("saving");
    try {
      const response = await fetch("/api/student/progress", {
        method: "PATCH", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId, lessonId: active.id, positionSeconds: seconds }),
      });
      setSaveStatus(response.ok ? "saved" : "idle");
    } catch { setSaveStatus("idle"); }
  }

  function selectLesson(id: string) {
    void savePlaybackPosition(true);
    videoRef.current = null;
    lastSavedAt.current = 0;
    setSaveStatus("idle");
    setActiveId(id);
    setVideoError(false);
    const url = new URL(window.location.href);
    url.searchParams.set("courseId", courseId);
    url.searchParams.set("lessonId", id);
    window.history.replaceState({}, "", url.toString());
  }

  async function askSparkAI(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = aiQuestion.trim();
    if (!question || aiBusy) return;
    setAiBusy(true); setAiError(""); setAiAnswer("");
    try {
      let conversationId = aiConversationId;
      if (!conversationId) {
        const created = await fetch("/api/ai/conversations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ courseId, title: "Lesson companion" }) });
        const payload = await created.json();
        if (!created.ok || !payload.conversation?.id) throw new Error(payload.error || "Spark AI could not start a conversation.");
        conversationId = payload.conversation.id; setAiConversationId(conversationId);
      }
      const response = await fetch("/api/ai/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ courseId, conversationId, lessonId: active.id, question }) });
      if (!response.ok || !response.body) { const payload = await response.json().catch(() => ({})); throw new Error(payload.error || "Spark AI is unavailable."); }
      const reader = response.body.getReader(); const decoder = new TextDecoder(); let buffer = "";
      while (true) { const { value, done } = await reader.read(); if (done) break; buffer += decoder.decode(value, { stream: true }); const frames = buffer.split("\n\n"); buffer = frames.pop() || ""; for (const frame of frames) { const line = frame.split("\n").find(part => part.startsWith("data:")); if (!line) continue; const data = JSON.parse(line.slice(5).trim()) as { type?: string; text?: string; message?: string }; if (data.type === "delta" && data.text) setAiAnswer(current => current + data.text); if (data.type === "error") throw new Error(data.message || "The response was interrupted."); } }
      setAiQuestion("");
    } catch (error) { setAiError(error instanceof Error ? error.message : "Spark AI could not answer."); }
    finally { setAiBusy(false); }
  }

  function markComplete() {
    if (!active) return;
    const data = new FormData();
    data.set("courseId", courseId);
    data.set("lessonId", active.id);
    data.set("completed", "true");
    const form = document.createElement("form");
    form.method = "POST";
    form.action = "/api/student/progress";
    for (const [key, value] of data.entries()) {
      const input = document.createElement("input");
      input.type = "hidden";
      input.name = key;
      input.value = String(value);
      form.appendChild(input);
    }
    document.body.appendChild(form);
    form.requestSubmit();
  }

  if (!active) return <div className="rounded-3xl border border-white/10 bg-[#171713] p-8 text-white">The instructor has not added lessons to this course yet.</div>;

  return (
    <div className="min-h-[calc(100vh-9rem)] overflow-hidden rounded-[28px] border border-[#302c22] bg-[#11110f] text-[#f5f0e5] shadow-[0_24px_80px_rgba(20,17,10,.16)]">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 px-5 py-4 sm:px-7">
        <div className="min-w-0">
          <Link href="/student/my-courses" className="text-[10px] font-bold uppercase tracking-[.2em] text-[#c6a96b] hover:text-[#ead5a3]">← My learning</Link>
          <h1 className="mt-1 truncate text-base font-semibold tracking-tight sm:text-lg">{courseTitle}</h1>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden text-right sm:block"><p className="text-[10px] uppercase tracking-[.15em] text-white/45">Course progress</p><p className="text-sm font-semibold">{progress}% complete</p></div>
          <div className="h-2 w-24 overflow-hidden rounded-full bg-white/10 sm:w-32"><div className="h-full rounded-full bg-[#d5b878] transition-all" style={{ width: `${progress}%` }} /></div>
          <button type="button" onClick={() => setShowPlaylist(v => !v)} className="rounded-xl border border-white/15 px-3 py-2 text-xs font-semibold hover:bg-white/10 lg:hidden">{showPlaylist ? "Hide lessons" : "Lessons"}</button>
        </div>
      </header>

      <div className="grid min-h-[680px] lg:grid-cols-[minmax(0,1fr)_350px]">
        <main className="min-w-0">
          <div className="border-b border-white/10 bg-[radial-gradient(ellipse_at_top_left,rgba(185,148,76,.12),transparent_50%)] p-4 sm:p-7">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div><p className="text-[10px] font-bold uppercase tracking-[.22em] text-[#c9aa6b]">Now learning · Lesson {index + 1} of {lessons.length}</p><h2 className="mt-1 text-lg font-semibold sm:text-xl">{active.title}</h2></div>
              <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[10px] capitalize text-white/65">{active.content_type || "Lesson"}</span>
            </div>

            <div className="group relative aspect-video overflow-hidden rounded-2xl border border-white/10 bg-black shadow-[0_18px_50px_rgba(0,0,0,.4)]">
              {video.kind === "file" && !videoError ? (
                <video key={video.src + active.id} ref={videoRef} className="h-full w-full bg-black object-contain" src={video.src} controls playsInline preload="metadata" controlsList="nodownload" onLoadedMetadata={event => { const saved = lessonPositions[active.id] || 0; if (saved > 0 && saved < event.currentTarget.duration - 2) event.currentTarget.currentTime = saved; }} onTimeUpdate={() => void savePlaybackPosition()} onPause={() => void savePlaybackPosition(true)} onError={() => setVideoError(true)}>
                  Your browser does not support embedded video playback.
                </video>
              ) : video.kind === "embed" && !videoError ? (
                <iframe key={video.src} src={video.src} title={active.title} className="h-full w-full border-0 bg-black" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" onError={() => setVideoError(true)} />
              ) : video.kind === "none" ? (
                <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                  <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#c9aa6b]/30 bg-[#c9aa6b]/10 text-2xl text-[#d7bd85]">▶</div>
                  <p className="text-sm font-semibold">Your lesson is ready</p><p className="mt-2 max-w-sm text-xs leading-5 text-white/45">This lesson has no video yet. Read the lesson material below or continue to the next lesson.</p>
                </div>
              ) : (
                <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                  <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-300/10 text-2xl text-amber-200">!</div>
                  <p className="text-sm font-semibold">This video source cannot be embedded</p>
                  <p className="mt-2 max-w-md text-xs leading-5 text-white/50">Ask the instructor to provide a supported video link or upload an MP4/WebM lesson file. Students remain in the Academy player.</p>
                </div>
              )}
              {videoError && <div className="absolute inset-0 flex items-center justify-center bg-black/90 p-6 text-center text-xs text-white/70">The video could not be loaded. Check the lesson source or ask the instructor to replace it.</div>}
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[10px] text-white/40">
              <span>Playback stays inside Spark Stack Academy</span>
              <span>{saveStatus === "saving" ? "Saving progress…" : saveStatus === "saved" ? "Progress saved" : "Resume progress is saved automatically"}</span>
            </div>
          </div>

          <section className="p-5 sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#c9aa6b]">Lesson material</p><h3 className="mt-1 text-lg font-semibold">Explore the lesson</h3></div>
              <button type="button" onClick={() => setShowNotes(v => !v)} className="rounded-xl border border-white/15 px-3 py-2 text-xs text-white/70 hover:bg-white/5">{showNotes ? "Hide notes" : "Lesson notes"}</button>
            </div>
            {body ? <div className="mt-5 whitespace-pre-wrap text-sm leading-7 text-white/70">{body}</div> : <p className="mt-5 text-sm text-white/40">No written material has been added to this lesson.</p>}
            {showNotes && <div className="mt-5 rounded-2xl border border-[#c9aa6b]/20 bg-[#c9aa6b]/5 p-4"><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#d4b979]">Instructor notes</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-white/65">{notes || "No additional notes for this lesson."}</p></div>}
            <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5">
              {previous ? <button type="button" onClick={() => selectLesson(previous.id)} className="rounded-xl border border-white/15 px-4 py-3 text-xs font-semibold text-white/75 hover:bg-white/5">← Previous lesson</button> : <span />}
              <div className="flex flex-wrap gap-2">
                {!completed.has(active.id) && <button type="button" onClick={markComplete} className="rounded-xl bg-[#d8bd82] px-4 py-3 text-xs font-bold text-[#211b10] hover:bg-[#ead5a3]">Mark as complete ✓</button>}
                {next && <button type="button" onClick={() => selectLesson(next.id)} className="rounded-xl border border-[#d8bd82]/40 px-4 py-3 text-xs font-semibold text-[#e1c98f] hover:bg-[#d8bd82]/10">Next lesson →</button>}
                {!next && <span className="rounded-xl border border-emerald-300/20 bg-emerald-300/5 px-4 py-3 text-xs font-semibold text-emerald-200">End of course</span>}
              </div>
            </div>
          </section>

          <section className="border-t border-white/10 px-5 py-6 sm:px-7">
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Learning tools">
              {([["transcript","Transcript"],["resources","Resources"],["assignments","Practical work"],["spark-ai","Spark AI"]] as const).map(([key,label]) => <button key={key} type="button" role="tab" aria-selected={studyTab===key} onClick={() => setStudyTab(key)} className={`rounded-xl px-3 py-2 text-xs font-semibold transition ${studyTab===key ? "bg-[#d8bd82] text-[#211b10]" : "border border-white/10 text-white/65 hover:bg-white/5"}`}>{label}</button>)}
            </div>
            {studyTab === "transcript" && <div className="mt-5"><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#c9aa6b]">Lesson transcript</p>{transcript ? <div className="mt-3 max-h-[440px] overflow-y-auto whitespace-pre-wrap rounded-2xl border border-white/10 bg-black/20 p-4 text-sm leading-7 text-white/70">{transcript}</div> : <p className="mt-3 text-sm text-white/40">No transcript has been published for this lesson yet. The instructor can add transcript text to the lesson content.</p>}</div>}
            {studyTab === "resources" && <div className="mt-5"><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#c9aa6b]">Downloadable learning materials</p>{resources.length ? <div className="mt-3 grid gap-2 sm:grid-cols-2">{resources.map((resource,index) => <a key={resource.url+index} href={resource.url} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[.03] p-4 hover:border-[#c9aa6b]/40"><span className="min-w-0"><span className="block truncate text-sm font-medium text-white/85">{resource.title}</span><span className="mt-1 block text-[10px] uppercase text-white/40">{resource.type}</span></span><span className="text-xs text-[#d8bd82]">Open ↗</span></a>)}</div> : <p className="mt-3 text-sm text-white/40">No downloadable resources have been attached to this lesson yet.</p>}</div>}
            {studyTab === "assignments" && <div className="mt-5"><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#c9aa6b]">Practical assignments</p>{assignments.length ? <div className="mt-3 space-y-3">{assignments.map(assignment => <article key={assignment.id} className="rounded-2xl border border-white/10 bg-white/[.03] p-4"><div className="flex flex-wrap items-start justify-between gap-2"><h4 className="text-sm font-semibold">{assignment.title}</h4><span className="text-[10px] text-white/45">Maximum {assignment.max_score} points</span></div><p className="mt-2 whitespace-pre-wrap text-xs leading-6 text-white/60">{assignment.instructions}</p>{assignment.due_at && <p className="mt-2 text-[10px] text-[#d8bd82]">Due {new Date(assignment.due_at).toLocaleString()}</p>}<form action="/api/student/assignments/submit" method="POST" className="mt-4 space-y-2"><input type="hidden" name="assignmentId" value={assignment.id}/><textarea name="submissionText" required minLength={5} maxLength={12000} rows={4} placeholder="Write your response or provide a project submission link..." className="w-full rounded-xl border border-white/10 bg-black/30 p-3 text-xs text-white outline-none placeholder:text-white/30 focus:border-[#c9aa6b]/60"/><button type="submit" className="rounded-xl bg-[#d8bd82] px-4 py-2.5 text-xs font-bold text-[#211b10] hover:bg-[#ead5a3]">Submit practical work</button></form></article>)}</div> : <p className="mt-3 text-sm text-white/40">No practical assignments are currently published for this course.</p>}</div>}
            {studyTab === "spark-ai" && <div className="mt-5"><div className="flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#d8bd82]/15 text-[#e4c98d]">✦</span><div><p className="text-sm font-semibold">Spark AI Lesson Companion</p><p className="text-[10px] text-white/40">Answers grounded in your enrolled course materials</p></div></div><form onSubmit={askSparkAI} className="mt-4 flex flex-col gap-2 sm:flex-row"><input value={aiQuestion} onChange={event => setAiQuestion(event.target.value)} maxLength={3000} placeholder="Ask about this course…" className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/30 px-3 py-3 text-xs text-white outline-none placeholder:text-white/30 focus:border-[#c9aa6b]/60"/><button disabled={aiBusy || !aiQuestion.trim()} className="rounded-xl bg-[#d8bd82] px-4 py-3 text-xs font-bold text-[#211b10] disabled:opacity-50">{aiBusy ? "Thinking…" : "Ask Spark AI"}</button></form>{aiAnswer && <div className="mt-4 whitespace-pre-wrap rounded-2xl border border-[#c9aa6b]/20 bg-[#c9aa6b]/5 p-4 text-sm leading-7 text-white/75">{aiAnswer}</div>}{aiError && <p role="alert" className="mt-3 text-xs text-rose-300">{aiError}</p>}<p className="mt-3 text-[10px] leading-5 text-white/35">Spark AI availability depends on Founder approval, privacy review, model benchmarking and usage controls. Do not submit passwords or sensitive personal information.</p></div>}
          </section>
        </main>

        <aside className={`${showPlaylist ? "block" : "hidden"} border-t border-white/10 bg-[#171713] lg:block lg:border-l lg:border-t-0`}>
          <div className="sticky top-0">
            <div className="border-b border-white/10 p-5">
              <p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#c9aa6b]">Your curriculum</p>
              <div className="mt-1 flex items-end justify-between"><h3 className="text-lg font-semibold">Course lessons</h3><span className="text-xs text-white/45">{completed.size}/{lessons.length} done</span></div>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-[#d8bd82]" style={{ width: `${progress}%` }} /></div>
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Find a lesson..." className="mt-4 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-xs text-white outline-none placeholder:text-white/30 focus:border-[#c9aa6b]/60" />
            </div>
            <div className="max-h-[calc(100vh-18rem)] overflow-y-auto p-3">
              {filteredModules.map((module, moduleIndex) => (
                <div key={module.id} className="mb-3">
                  <div className="flex items-center justify-between px-3 py-2"><p className="text-[10px] font-bold uppercase tracking-[.16em] text-white/45">{moduleIndex + 1}. {module.title}</p><span className="text-[10px] text-white/30">{module.lessons.filter(l => completed.has(l.id)).length}/{module.lessons.length}</span></div>
                  <div className="space-y-1">{module.lessons.map(lesson => {
                    const activeLesson = lesson.id === active.id;
                    const lessonIndex = lessons.findIndex(l => l.id === lesson.id);
                    const duration = formatDuration(lesson.content?.durationMinutes);
                    return <button key={lesson.id} type="button" onClick={() => { selectLesson(lesson.id); setShowPlaylist(false); }} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition ${activeLesson ? "border border-[#c9aa6b]/30 bg-[#c9aa6b]/10" : "border border-transparent hover:bg-white/5"}`}>
                      <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[10px] font-bold ${completed.has(lesson.id) ? "bg-emerald-300/15 text-emerald-200" : activeLesson ? "bg-[#d8bd82] text-[#211b10]" : "bg-white/5 text-white/45"}`}>{completed.has(lesson.id) ? "✓" : String(lessonIndex + 1).padStart(2, "0")}</span>
                      <span className="min-w-0 flex-1"><span className={`block truncate text-xs font-medium ${activeLesson ? "text-[#f0dba8]" : "text-white/75"}`}>{lesson.title}</span><span className="mt-1 block text-[10px] capitalize text-white/35">{lesson.content_type || "lesson"}{duration ? ` · ${duration}` : ""}</span></span>
                      {activeLesson && <span className="h-1.5 w-1.5 rounded-full bg-[#d8bd82]" />}
                    </button>;
                  })}</div>
                </div>
              ))}
              {filteredModules.length === 0 && <p className="px-3 py-8 text-center text-xs text-white/40">No lessons match your search.</p>}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
