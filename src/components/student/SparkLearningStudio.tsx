"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { SparkAILessonCompanion } from "@/components/student/SparkAILessonCompanion";

type Lesson = {
  id: string;
  module_id: string;
  title: string;
  position: number;
  content_type: string | null;
  content: Record<string, unknown> | null;
  is_preview: boolean;
};
type Module = { id: string; title: string; position: number };
type Assignment = { id: string; title: string; instructions: string; lesson_id: string | null; module_id: string | null; due_at: string | null; max_score: number };
type AssignmentSubmission = { assignment_id: string; status: string; score: number | null; feedback: string | null };
type QuizQuestion = { id: string; question_text: string; question_type: string; options: string[]; points: number };
type LearningQuiz = { id: string; title: string; instructions: string; lesson_id: string | null; module_id: string | null; pass_mark: number; attempts_allowed: number; is_paid: boolean; questions: QuizQuestion[] };
type QuizAttempt = { quiz_id: string; attempt_number: number; score: number | null; passed: boolean | null };
type Props = {
  courseId: string;
  courseTitle: string;
  modules: Module[];
  lessons: Lesson[];
  completedLessonIds: string[];
  unlockedLessonIds: string[];
  initialLessonId?: string;
  assignments: Assignment[];
  assignmentSubmissions: AssignmentSubmission[];
  quizzes: LearningQuiz[];
  quizAttempts: QuizAttempt[];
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
  courseId, courseTitle, modules, lessons, completedLessonIds, unlockedLessonIds, initialLessonId,
  assignments, assignmentSubmissions, quizzes, quizAttempts,
}: Props) {
  const unlocked = useMemo(() => new Set(unlockedLessonIds), [unlockedLessonIds]);
  const [activeId, setActiveId] = useState(initialLessonId && unlockedLessonIds.includes(initialLessonId) ? initialLessonId : unlockedLessonIds[0] || lessons[0]?.id || "");
  const [showPlaylist, setShowPlaylist] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [search, setSearch] = useState("");
  const [completed] = useState(() => new Set(completedLessonIds));
  const [videoError, setVideoError] = useState(false);
  const active = lessons.find(l => l.id === activeId) || lessons[0];
  const index = active ? lessons.findIndex(l => l.id === active.id) : -1;
  const next = index >= 0 ? lessons[index + 1] : undefined;
  const previous = index > 0 ? lessons[index - 1] : undefined;
  const content = active?.content || {};
  const video = useMemo(() => getVideoSource(content), [active?.id, content]);
  const body = typeof content.text === "string" ? content.text : typeof content.description === "string" ? content.description : "";
  const notes = typeof content.notes === "string" ? content.notes : "";
  const transcript = typeof content.transcript === "string" ? content.transcript : "";
  const resources = Array.isArray(content.resources) ? content.resources.filter((item): item is { title: string; url: string } =>
    !!item && typeof item === "object" && typeof (item as { title?: unknown }).title === "string" &&
    typeof (item as { url?: unknown }).url === "string" &&
    ((item as { url: string }).url.startsWith("/") && !(item as { url: string }).url.startsWith("//") ||
      /^https?:\/\//i.test((item as { url: string }).url))
  ) as { title: string; url: string }[] : [];
  const progress = lessons.length ? Math.round((completed.size / lessons.length) * 100) : 0;
  const attachedAssignments = assignments.filter(item => (!item.lesson_id && !item.module_id) || item.lesson_id === active?.id || (!item.lesson_id && item.module_id === active?.module_id));
  const attachedQuizzes = quizzes.filter(item => (!item.lesson_id && !item.module_id) || item.lesson_id === active?.id || (!item.lesson_id && item.module_id === active?.module_id));
  const filteredModules = modules.map(module => ({
    ...module,
    lessons: lessons.filter(lesson => lesson.module_id === module.id && lesson.title.toLowerCase().includes(search.toLowerCase())),
    assignments: assignments.filter(item => item.module_id === module.id),
    quizzes: quizzes.filter(item => item.module_id === module.id),
  })).filter(module => module.lessons.length > 0 || module.assignments.length > 0 || module.quizzes.length > 0);

  function selectLesson(id: string) {
    if (!unlocked.has(id)) return;
    setActiveId(id);
    setVideoError(false);
    const url = new URL(window.location.href);
    url.searchParams.set("courseId", courseId);
    url.searchParams.set("lessonId", id);
    window.history.replaceState({}, "", url.toString());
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
    <div className="min-h-0 overflow-hidden rounded-2xl border border-[#302c22] bg-[#11110f] text-[#f5f0e5] shadow-[0_24px_80px_rgba(20,17,10,.16)] sm:rounded-[28px] lg:min-h-[calc(100vh-9rem)]">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:gap-4 sm:px-7 sm:py-4">
        <div className="min-w-0">
          <Link href="/student/my-courses" className="text-[10px] font-bold uppercase tracking-[.2em] text-[#c6a96b] hover:text-[#ead5a3]">← My learning</Link>
          <h1 className="mt-1 truncate text-base font-semibold tracking-tight sm:text-lg">{courseTitle}</h1>
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="hidden text-right sm:block"><p className="text-[10px] uppercase tracking-[.15em] text-white/45">Course progress</p><p className="text-sm font-semibold">{progress}% complete</p></div>
          <div className="h-2 w-16 overflow-hidden rounded-full bg-white/10 sm:w-32"><div className="h-full rounded-full bg-[#d5b878] transition-all" style={{ width: `${progress}%` }} /></div>
          <button type="button" onClick={() => setShowPlaylist(true)} aria-expanded={showPlaylist} aria-controls="course-curriculum" className="rounded-xl border border-[#d8bd82]/30 bg-[#d8bd82]/10 px-3 py-2 text-xs font-semibold text-[#e3ca92] hover:bg-[#d8bd82]/15">{showPlaylist ? "Lessons open" : "Course lessons"}</button>
        </div>
      </header>

      <div className="grid min-h-0 lg:grid-cols-[minmax(0,1fr)_350px]">
        <main className="order-last min-w-0 lg:order-first">
          <div className="border-b border-white/10 bg-[radial-gradient(ellipse_at_top_left,rgba(185,148,76,.12),transparent_50%)] p-3 sm:p-7">
            <div className="mb-3 flex flex-wrap items-start justify-between gap-2 sm:mb-4 sm:gap-3">
              <div><p className="text-[10px] font-bold uppercase tracking-[.22em] text-[#c9aa6b]">Now learning · Lesson {index + 1} of {lessons.length}</p><h2 className="mt-1 text-base font-semibold leading-snug sm:text-xl">{active.title}</h2></div>
              <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[10px] capitalize text-white/65">{active.content_type || "Lesson"}</span>
            </div>

            <div className="group relative aspect-video w-full overflow-hidden rounded-xl border border-white/10 bg-black shadow-[0_18px_50px_rgba(0,0,0,.4)] sm:rounded-2xl">
              {video.kind === "file" && !videoError ? (
                <video key={video.src} className="h-full w-full bg-black object-contain" src={video.src} controls playsInline preload="metadata" controlsList="nodownload" onError={() => setVideoError(true)}>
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
            <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 text-[9px] leading-4 text-white/40 sm:mt-3 sm:gap-2 sm:text-[10px]">
              <span>Playback stays inside Spark Stack Academy</span>
              <span>Use the video controls for captions and playback speed when supported</span>
            </div>
          </div>

          <section className="p-4 sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#c9aa6b]">Lesson material</p><h3 className="mt-1 text-lg font-semibold">Explore the lesson</h3></div>
              <button type="button" onClick={() => setShowNotes(v => !v)} className="rounded-xl border border-white/15 px-3 py-2 text-xs text-white/70 hover:bg-white/5">{showNotes ? "Hide notes" : "Lesson notes"}</button>
            </div>
            {body ? <div className="mt-5 whitespace-pre-wrap text-sm leading-7 text-white/70">{body}</div> : <p className="mt-5 text-sm text-white/40">No written material has been added to this lesson.</p>}
            {showNotes && <div className="mt-5 rounded-2xl border border-[#c9aa6b]/20 bg-[#c9aa6b]/5 p-4"><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#d4b979]">Instructor notes</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-white/65">{notes || "No additional notes for this lesson."}</p></div>}
            {transcript && <div className="mt-5 rounded-2xl border border-white/10 bg-white/[.025] p-4"><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#d4b979]">Lesson transcript</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-white/65">{transcript}</p></div>}
            {resources.length > 0 && <div className="mt-5 rounded-2xl border border-white/10 bg-white/[.025] p-4"><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#d4b979]">Learning resources</p><div className="mt-3 space-y-2">{resources.map((resource,index) => <a key={index} href={resource.url} target={resource.url.startsWith("http") ? "_blank" : undefined} rel={resource.url.startsWith("http") ? "noreferrer" : undefined} className="flex items-center justify-between gap-3 rounded-lg border border-white/10 px-3 py-2.5 text-xs text-white/70 hover:border-[#d8bd82]/40 hover:text-[#e3ca92]"><span>{resource.title}</span><span className="text-[10px]">Open resource ↗</span></a>)}</div></div>}
            {active && <SparkAILessonCompanion courseId={courseId} lessonId={active.id} lessonTitle={active.title} />}
            {(attachedAssignments.length > 0 || attachedQuizzes.length > 0) && <section className="mt-8 space-y-5 border-t border-white/10 pt-6">
              <div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#c9aa6b]">Lesson assessments</p><h3 className="mt-1 text-lg font-semibold">Apply what you have learned</h3></div>
              {attachedAssignments.map(assignment => {
                const submission = assignmentSubmissions.find(item => item.assignment_id === assignment.id);
                return <article key={assignment.id} className="rounded-2xl border border-white/10 bg-white/[.035] p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#c9aa6b]">Practical assignment</p><h4 className="mt-1 text-sm font-semibold">{assignment.title}</h4></div><span className="text-[10px] text-white/45">{assignment.max_score} points</span></div>
                  <p className="mt-2 whitespace-pre-wrap text-xs leading-6 text-white/60">{assignment.instructions}</p>
                  <p className="mt-2 text-[10px] text-white/40">{assignment.due_at ? "Due " + new Date(assignment.due_at).toLocaleString() : "No deadline"}</p>
                  {submission ? <div className="mt-3 rounded-xl border border-white/10 bg-black/20 p-3 text-xs"><p className="font-semibold capitalize text-[#e3ca92]">{submission.status} · {submission.score === null ? "Awaiting grade" : "Score " + submission.score}</p>{submission.feedback && <p className="mt-2 text-white/60">{submission.feedback}</p>}</div> : <form action="/api/student/assignments/submit" method="post" className="mt-4 space-y-3"><input type="hidden" name="assignmentId" value={assignment.id}/><input type="hidden" name="returnTo" value={"/student/course-player?courseId=" + courseId + "&lessonId=" + active.id}/><textarea name="submissionText" required minLength={5} maxLength={12000} rows={5} placeholder="Write your response or include a link to your practical work..." className="w-full rounded-xl border border-white/10 bg-black/20 p-3 text-xs text-white placeholder:text-white/30"/><button className="rounded-xl bg-[#d8bd82] px-4 py-3 text-xs font-bold text-[#211b10]">Submit assignment</button></form>}
                </article>;
              })}
              {attachedQuizzes.map(quiz => {
                const attempts = quizAttempts.filter(item => item.quiz_id === quiz.id);
                const latestAttempt = [...attempts].sort((a,b) => b.attempt_number - a.attempt_number)[0];
                const exhausted = attempts.length >= quiz.attempts_allowed || latestAttempt?.passed === true;
                return <article key={quiz.id} className="rounded-2xl border border-white/10 bg-white/[.035] p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#c9aa6b]">Knowledge check</p><h4 className="mt-1 text-sm font-semibold">{quiz.title}</h4></div><span className="text-[10px] text-white/45">Pass mark {quiz.pass_mark}%</span></div>
                  {quiz.instructions && <p className="mt-2 text-xs leading-6 text-white/60">{quiz.instructions}</p>}
                  {quiz.is_paid ? <Link href="/student/quizzes" className="mt-3 inline-flex rounded-xl border border-[#d8bd82]/40 px-4 py-3 text-xs font-semibold text-[#e3ca92]">Open paid assessment access</Link> : exhausted ? <p className="mt-3 rounded-xl border border-white/10 p-3 text-xs text-white/55">{latestAttempt?.passed ? "Passed · " + latestAttempt.score + "%" : "Attempt limit reached · Latest score " + (latestAttempt?.score ?? "pending") + "%"}</p> : <form action="/api/student/quizzes/submit" method="post" className="mt-4 space-y-4"><input type="hidden" name="quizId" value={quiz.id}/><input type="hidden" name="returnTo" value={"/student/course-player?courseId=" + courseId + "&lessonId=" + active.id}/>{quiz.questions.map((question,index) => <fieldset key={question.id} className="border-b border-white/10 pb-3"><legend className="text-xs font-medium">{index+1}. {question.question_text} <span className="text-white/40">({question.points} pt)</span></legend><div className="mt-2 space-y-2">{question.options.map(option => <label key={option} className="flex items-center gap-2 text-xs text-white/65"><input type="radio" required name={"answer_" + question.id} value={option} className="accent-[#d8bd82]"/>{option}</label>)}</div></fieldset>)}<button className="rounded-xl bg-[#d8bd82] px-4 py-3 text-xs font-bold text-[#211b10]">Submit quiz · Attempt {attempts.length + 1}</button></form>}
                  {latestAttempt && <p className="mt-3 text-[10px] text-white/40">Previous attempt: {latestAttempt.score ?? "Pending"}%{latestAttempt.passed ? " · Passed" : ""}</p>}
                </article>;
              })}
            </section>}
            <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5">
              {previous ? <button type="button" onClick={() => selectLesson(previous.id)} className="rounded-xl border border-white/15 px-4 py-3 text-xs font-semibold text-white/75 hover:bg-white/5">← Previous lesson</button> : <span />}
              <div className="flex flex-wrap gap-2">
                {!completed.has(active.id) && <button type="button" onClick={markComplete} className="rounded-xl bg-[#d8bd82] px-4 py-3 text-xs font-bold text-[#211b10] hover:bg-[#ead5a3]">Mark as complete ✓</button>}
                {next && unlocked.has(next.id) && <button type="button" onClick={() => selectLesson(next.id)} className="rounded-xl border border-[#d8bd82]/40 px-4 py-3 text-xs font-semibold text-[#e1c98f] hover:bg-[#d8bd82]/10">Next lesson →</button>}
              {next && !unlocked.has(next.id) && <span className="rounded-xl border border-white/10 px-4 py-3 text-xs text-white/40">Next lesson locked · Complete this lesson first</span>}
                {!next && <span className="rounded-xl border border-emerald-300/20 bg-emerald-300/5 px-4 py-3 text-xs font-semibold text-emerald-200">End of course</span>}
              </div>
            </div>
          </section>
        </main>

        <aside id="course-curriculum" role="dialog" aria-modal="true" aria-label="Course curriculum" onClick={() => setShowPlaylist(false)} className={`${showPlaylist ? "flex" : "hidden"} fixed inset-0 z-50 items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-6`}>
          <div onClick={event => event.stopPropagation()} className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#4a402d] bg-[#171713] shadow-2xl">
            <div className="border-b border-white/10 p-5">
              <div className="flex items-start justify-between gap-3">
                <div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#c9aa6b]">Your curriculum</p>
                <div className="mt-1 flex items-end justify-between"><h3 className="text-lg font-semibold">Course lessons</h3><span className="text-xs text-white/45">{completed.size}/{lessons.length} done</span></div></div>
                <button type="button" onClick={() => setShowPlaylist(false)} aria-label="Close course curriculum" className="rounded-lg border border-white/15 px-3 py-2 text-xs text-white/70 hover:bg-white/10">Close ✕</button>
              </div>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-[#d8bd82]" style={{ width: `${progress}%` }} /></div>
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Find a lesson..." className="mt-4 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-xs text-white outline-none placeholder:text-white/30 focus:border-[#c9aa6b]/60" />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
              {filteredModules.map((module, moduleIndex) => (
                <div key={module.id} className="mb-3">
                  <div className="flex items-center justify-between px-3 py-2"><p className="text-[10px] font-bold uppercase tracking-[.16em] text-white/45">{moduleIndex + 1}. {module.title}</p><span className="text-[10px] text-white/30">{module.lessons.filter(l => completed.has(l.id)).length}/{module.lessons.length}</span></div>
                  <div className="space-y-1">{module.lessons.map(lesson => {
                    const activeLesson = lesson.id === active.id;
                    const lessonIndex = lessons.findIndex(l => l.id === lesson.id);
                    const duration = formatDuration(lesson.content?.durationMinutes);
                    const locked = !unlocked.has(lesson.id);
                    return <button key={lesson.id} type="button" disabled={locked} onClick={() => { selectLesson(lesson.id); setShowPlaylist(false); }} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition disabled:cursor-not-allowed disabled:opacity-40 ${activeLesson ? "border border-[#c9aa6b]/30 bg-[#c9aa6b]/10" : "border border-transparent hover:bg-white/5"}`}>
                      <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[10px] font-bold ${completed.has(lesson.id) ? "bg-emerald-300/15 text-emerald-200" : activeLesson ? "bg-[#d8bd82] text-[#211b10]" : "bg-white/5 text-white/45"}`}>{completed.has(lesson.id) ? "✓" : String(lessonIndex + 1).padStart(2, "0")}</span>
                      <span className="min-w-0 flex-1"><span className={`block truncate text-xs font-medium ${activeLesson ? "text-[#f0dba8]" : "text-white/75"}`}>{lesson.title}</span><span className="mt-1 block text-[10px] capitalize text-white/35">{lesson.content_type || "lesson"}{duration ? ` · ${duration}` : ""}</span></span>
                      {locked ? <span className="text-[10px] text-white/40">Locked</span> : activeLesson ? <span className="h-1.5 w-1.5 rounded-full bg-[#d8bd82]" /> : null}
                    </button>;
                  })}</div>
                  {(module.quizzes.length > 0 || module.assignments.length > 0) && <div className="mt-2 space-y-1 border-t border-white/10 pt-2">
                    {module.quizzes.map(quiz => <button key={quiz.id} type="button" onClick={() => { const targetLesson = lessons.find(lesson => lesson.id === quiz.lesson_id) || [...module.lessons].sort((a,b) => a.position - b.position).at(-1); if (targetLesson && unlocked.has(targetLesson.id)) setActiveId(targetLesson.id); setShowPlaylist(false); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left hover:bg-white/5">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-300/10 text-xs text-violet-200">Q</span><span className="min-w-0 flex-1"><span className="block truncate text-xs font-medium text-white/80">{quiz.title}</span><span className="block text-[10px] text-white/35">Module quiz · {quiz.pass_mark}% pass mark</span></span><span className="text-[10px] text-white/40">Quiz →</span>
                    </button>)}
                    {module.assignments.map(assignment => <button key={assignment.id} type="button" onClick={() => { const targetLesson = lessons.find(lesson => lesson.id === assignment.lesson_id) || [...module.lessons].sort((a,b) => a.position - b.position).at(-1); if (targetLesson && unlocked.has(targetLesson.id)) setActiveId(targetLesson.id); setShowPlaylist(false); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left hover:bg-white/5">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-300/10 text-xs text-emerald-200">A</span><span className="min-w-0 flex-1"><span className="block truncate text-xs font-medium text-white/80">{assignment.title}</span><span className="block text-[10px] text-white/35">Module assignment · {assignment.max_score} points</span></span><span className="text-[10px] text-white/40">Task →</span>
                    </button>)}
                  </div>}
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
