"use client";

import { useState, type FormEvent } from "react";

type Message = { role: "user" | "assistant"; content: string };

export function SparkAILessonCompanion({ courseId, lessonId, lessonTitle }: { courseId: string; lessonId: string; lessonTitle: string }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = draft.trim();
    if (!question || pending) return;
    const previous = messages.slice(-6);
    setMessages(current => [...current, { role: "user", content: question }]);
    setDraft("");
    setError("");
    setPending(true);
    try {
      const response = await fetch("/api/student/spark-ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId, lessonId, message: question, history: previous }),
      });
      const result = await response.json() as { answer?: string; error?: string };
      if (!response.ok || !result.answer) throw new Error(result.error || "Spark AI could not respond.");
      setMessages(current => [...current, { role: "assistant", content: result.answer! }]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Spark AI could not respond. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="mt-8 overflow-hidden rounded-2xl border border-[#d8bd82]/25 bg-gradient-to-br from-[#24231e] to-[#151512] text-white shadow-[0_16px_45px_rgba(0,0,0,.18)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-4 sm:px-5">
        <div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#d8bd82]">Spark AI · Learning companion</p><h3 className="mt-1 text-sm font-semibold">Ask about {lessonTitle}</h3><p className="mt-1 text-[10px] text-white/45">Grounded in your current course and lesson</p></div>
        <span className="rounded-full border border-[#d8bd82]/30 px-3 py-1 text-[9px] font-semibold text-[#e4cf9f]">AI support</span>
      </div>
      <div className="max-h-[360px] space-y-3 overflow-y-auto px-4 py-4 sm:px-5" aria-live="polite">
        {!messages.length && <div className="rounded-xl border border-white/10 bg-white/[.035] p-4"><p className="text-xs leading-5 text-white/70">I can explain a difficult concept, summarise the lesson, give you practice examples, or help you prepare for the assessment.</p><p className="mt-2 text-[10px] text-white/35">Try: “Explain this concept with a practical example.”</p></div>}
        {messages.map((item, index) => <div key={index} className={item.role === "user" ? "ml-auto max-w-[90%] rounded-2xl rounded-br-sm bg-[#d8bd82] px-3 py-2.5 text-xs leading-5 text-[#211b10]" : "max-w-[94%] whitespace-pre-wrap rounded-2xl rounded-bl-sm border border-white/10 bg-white/[.06] px-3 py-2.5 text-xs leading-6 text-white/80"}>{item.content}</div>)}
        {pending && <p className="text-[10px] text-[#e4cf9f]">Spark AI is thinking…</p>}
      </div>
      {error && <p role="alert" className="mx-4 mb-3 rounded-lg border border-amber-300/20 bg-amber-300/10 px-3 py-2 text-[10px] text-amber-100 sm:mx-5">{error}</p>}
      <form onSubmit={send} className="flex gap-2 border-t border-white/10 p-3 sm:p-4">
        <input value={draft} onChange={event => setDraft(event.target.value)} maxLength={1200} placeholder="Ask Spark AI about this lesson…" aria-label="Ask Spark AI" className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-xs text-white outline-none placeholder:text-white/35 focus:border-[#d8bd82]/60" />
        <button disabled={pending || !draft.trim()} className="rounded-xl bg-[#d8bd82] px-4 py-3 text-xs font-bold text-[#211b10] disabled:cursor-not-allowed disabled:opacity-50">{pending ? "…" : "Ask"}</button>
      </form>
      <p className="px-4 pb-3 text-[9px] leading-4 text-white/35 sm:px-5">AI-generated learning support. Verify important information against course materials and your instructor’s guidance. Daily message limits apply.</p>
    </section>
  );
}
