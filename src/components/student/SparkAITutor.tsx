"use client";

import { useMemo, useRef, useState } from "react";
import { BookOpen, LoaderCircle, Send, Sparkles, Square, X } from "lucide-react";

type Course = { id: string; title: string };
type Source = { number: number; id: string; title: string };
type Message = { role: "user" | "assistant"; content: string; sources?: Source[] };

export default function SparkAITutor({ courses }: { courses: Course[] }) {
  const [courseId, setCourseId] = useState(courses[0]?.id ?? "");
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  const selectedCourse = useMemo(() => courses.find((course) => course.id === courseId), [courses, courseId]);

  async function send() {
    const prompt = question.trim();
    if (!prompt || busy || !courseId) return;
    setQuestion("");
    setError("");
    const nextMessages = [...messages, { role: "user" as const, content: prompt }];
    setMessages([...nextMessages, { role: "assistant", content: "" }]);
    setBusy(true);
    const abort = new AbortController();
    controller.current = abort;
    try {
      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId, question: prompt, history: messages.slice(-6).map(({ role, content }) => ({ role, content })) }),
        signal: abort.signal,
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({})) as { error?: string };
        throw new Error(payload.error || "Spark AI could not answer this question.");
      }
      if (!response.body) throw new Error("The response stream was unavailable.");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let answer = "";
      let sources: Source[] = [];
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split("\n\n");
        buffer = frames.pop() ?? "";
        for (const frame of frames) {
          const line = frame.split("\n").find((item) => item.startsWith("data:"));
          if (!line) continue;
          try {
            const event = JSON.parse(line.slice(5).trim()) as { type: string; text?: string; sources?: Source[]; message?: string };
            if (event.type === "sources" && event.sources) sources = event.sources;
            if (event.type === "delta" && event.text) {
              answer += event.text;
              setMessages([...nextMessages, { role: "assistant", content: answer, sources }]);
            }
            if (event.type === "error") throw new Error(event.message || "The response was interrupted.");
          } catch (eventError) {
            if (eventError instanceof Error && eventError.message !== "Unexpected end of JSON input") throw eventError;
          }
        }
      }
      setMessages([...nextMessages, { role: "assistant", content: answer || "I could not generate a response. Please try again.", sources }]);
    } catch (sendError) {
      if (sendError instanceof Error && sendError.name === "AbortError") {
        setMessages((current) => current.at(-1)?.content ? current : current.slice(0, -1));
      } else {
        setMessages((current) => current.at(-1)?.content ? current : current.slice(0, -1));
        setError(sendError instanceof Error ? sendError.message : "Spark AI is temporarily unavailable.");
      }
    } finally {
      controller.current = null;
      setBusy(false);
    }
  }

  function stop() { controller.current?.abort(); }

  return (
    <section className="overflow-hidden rounded-[22px] border border-[#e8e2d6] bg-white shadow-[0_18px_50px_rgba(25,23,17,.05)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eeeae2] p-4 sm:px-5">
        <div className="flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#f6f0e2] text-[#98763b]"><Sparkles size={16}/></span><div><p className="text-xs font-bold">Course tutor</p><p className="text-[10px] text-[#918b80]">Grounded in published lessons</p></div></div>
        <label className="flex items-center gap-2 text-[10px] font-semibold text-[#77736b]"><span>Course</span><select value={courseId} onChange={(event) => { setCourseId(event.target.value); setMessages([]); setError(""); }} disabled={busy} className="max-w-[220px] rounded-lg border border-[#e8e2d6] bg-[#fbfaf7] px-3 py-2 text-xs text-[#292820] outline-none">{courses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}</select></label>
      </div>
      <div className="min-h-[360px] max-h-[620px] space-y-5 overflow-y-auto bg-[#fbfaf7] p-4 sm:p-6" aria-live="polite">
        {!messages.length && <div className="mx-auto flex max-w-lg flex-col items-center py-12 text-center"><div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#f3ecdc] text-[#98763b]"><BookOpen size={24}/></div><h3 className="mt-4 text-lg font-semibold">What are you learning today?</h3><p className="mt-2 text-xs leading-5 text-[#77736b]">Ask for an explanation, a worked example, or help understanding a concept in {selectedCourse?.title ?? "your course"}.</p><div className="mt-5 flex flex-wrap justify-center gap-2">{["Explain a key concept","Give me a worked example","Summarise this topic"].map((suggestion) => <button key={suggestion} type="button" onClick={() => setQuestion(suggestion)} className="rounded-full border border-[#e6dfd1] bg-white px-3 py-2 text-[10px] font-semibold text-[#786743] hover:border-[#c7a665]">{suggestion}</button>)}</div></div>}
        {messages.map((message, index) => <div key={index} className={message.role === "user" ? "ml-auto max-w-[88%]" : "mr-auto max-w-[94%]"}>
          <div className={message.role === "user" ? "rounded-2xl rounded-br-md bg-[#1d201a] px-4 py-3 text-sm leading-6 text-white" : "rounded-2xl rounded-bl-md border border-[#eae4d8] bg-white px-4 py-3 text-sm leading-7 text-[#35342e]"}>
            {message.role === "assistant" && <p className="mb-2 flex items-center gap-2 text-[9px] font-extrabold uppercase tracking-[.17em] text-[#98763b]"><Sparkles size={12}/> Spark AI</p>}
            <p className="whitespace-pre-wrap">{message.content || (busy && index === messages.length - 1 ? "Thinking…" : "")}</p>
          </div>
          {message.role === "assistant" && message.sources?.length ? <div className="mt-2 flex flex-wrap gap-2">{message.sources.map((source) => <a key={source.id} href={"/student/course-player?courseId="+encodeURIComponent(courseId)+"&lessonId="+encodeURIComponent(source.id)} className="inline-flex items-center gap-1.5 rounded-lg border border-[#e7dfcf] bg-[#faf7f0] px-2.5 py-1.5 text-[10px] font-semibold text-[#806638]"><BookOpen size={11}/> {source.title}</a>)}</div> : null}
        </div>)}
        {error && <div role="alert" className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-3 text-xs text-rose-800"><span>{error}</span><button type="button" onClick={() => setError("")} aria-label="Dismiss error"><X size={14}/></button></div>}
      </div>
      <form className="border-t border-[#eeeae2] bg-white p-3 sm:p-4" onSubmit={(event) => { event.preventDefault(); void send(); }}>
        <label htmlFor="spark-ai-question" className="sr-only">Ask Spark AI a question</label>
        <div className="flex items-end gap-2 rounded-2xl border border-[#e7e1d5] bg-[#fbfaf7] p-2 focus-within:border-[#c7a665]">
          <textarea id="spark-ai-question" value={question} onChange={(event) => setQuestion(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void send(); } }} rows={2} maxLength={3000} placeholder="Ask a question about your course…" disabled={busy} className="max-h-36 min-h-[48px] flex-1 resize-y bg-transparent px-2 py-2 text-sm text-[#292820] outline-none placeholder:text-[#a49d91] disabled:opacity-50"/>
          {busy ? <button type="button" onClick={stop} aria-label="Stop response" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#ede8dc] text-[#6d5a35]"><Square size={14}/></button> : <button type="submit" disabled={!question.trim()} aria-label="Send question" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#d7b66f] text-[#211b10] disabled:opacity-40"><Send size={15}/></button>}
        </div>
        <p className="mt-2 px-1 text-[9px] text-[#a09a8e]">Enter to send · Shift + Enter for a new line · Responses are based on course sources.</p>
      </form>
    </section>
  );
}
