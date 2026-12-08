"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Bot, Plus, Send, Trash2, Sparkles, MessageSquare, RefreshCw } from "lucide-react";
import { AcademyConfirmDialog } from "@/components/ui/academy-overlay";

type Conversation = { id: string; title: string; updated_at: string; context?: Record<string, string> };
type Message = { id?: string; role: "user" | "assistant"; content: string; created_at?: string };

const starters = [
  "Prepare my executive briefing from the current Academy indicators.",
  "Identify the most important risks requiring Founder attention.",
  "Review learner growth, course readiness and institution onboarding.",
  "Summarise payment and instructor payout operations without taking action.",
];

export function FounderSparkAIWorkspace({ enabled }: { enabled: boolean }) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<Conversation | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const loadConversations = useCallback(async () => {
    const response = await fetch("/api/spark-ai/conversations?portal=founder", { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to load conversations.");
    const items = (data.conversations || []) as Conversation[];
    setConversations(items);
    return items;
  }, []);

  const loadHistory = useCallback(async (id: string) => {
    const response = await fetch("/api/spark-ai/conversations/" + id, { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to load this conversation.");
    setMessages((data.messages || []) as Message[]);
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const items = await loadConversations();
        if (!mounted) return;
        if (items[0]) {
          setActiveId(items[0].id);
          await loadHistory(items[0].id);
        }
      } catch (e) {
        if (mounted) setError(e instanceof Error ? e.message : "Spark AI is unavailable.");
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, [loadConversations, loadHistory]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, sending]);

  async function createConversation() {
    setError("");
    const response = await fetch("/api/spark-ai/conversations", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ portal: "founder", title: "New conversation" }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to start a conversation.");
    const item = data.conversation as Conversation;
    setConversations(current => [item, ...current]);
    setActiveId(item.id);
    return item.id;
  }

  async function selectConversation(id: string) {
    setError("");
    setActiveId(id);
    try { await loadHistory(id); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to load conversation."); }
  }

  async function deleteConversation(id: string) {
    setDeleteTarget(null);
    const response = await fetch("/api/spark-ai/conversations/" + id, { method: "DELETE" });
    const data = await response.json();
    if (!response.ok) { setError(data.error || "Unable to delete conversation."); return; }
    const remaining = conversations.filter(item => item.id !== id);
    setConversations(remaining);
    if (activeId === id) {
      setMessages([]);
      setActiveId("");
      if (remaining[0]) await selectConversation(remaining[0].id);
    }
  }

  async function sendMessage(event?: FormEvent, value?: string) {
    event?.preventDefault();
    const content = (value ?? draft).trim();
    if (!content || sending) return;
    setError("");
    setSending(true);
    setDraft("");
    let conversationId = activeId;
    const optimistic: Message = { role: "user", content };
    setMessages(current => [...current, optimistic, { role: "assistant", content: "" }]);
    try {
      if (!conversationId) conversationId = await createConversation();
      const response = await fetch("/api/spark-ai/chat", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId, message: content }),
      });
      if (!response.ok || !response.body) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Spark AI could not respond.");
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let answer = "";
      while (true) {
        const { done, value: chunk } = await reader.read();
        if (done) break;
        buffer += decoder.decode(chunk, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          if (!line.startsWith("data:")) continue;
          const raw = line.slice(5).trim();
          if (!raw || raw === "[DONE]") continue;
          try {
            const payload = JSON.parse(raw);
            const delta = payload.choices?.[0]?.delta?.content;
            if (typeof delta === "string") answer += delta;
            else if (Array.isArray(delta)) answer += delta.map((part: { text?: string }) => part.text || "").join("");
            setMessages(current => current.map((message, index) => index === current.length - 1 ? { ...message, content: answer } : message));
          } catch { /* Ignore non-JSON SSE frames. */ }
        }
      }
      if (!answer.trim()) throw new Error("Spark AI returned an empty response. Please retry.");
      await loadConversations();
    } catch (e) {
      setMessages(current => current.filter((message, index) => !(index === current.length - 1 && message.role === "assistant" && !message.content)));
      setDraft(content);
      setError(e instanceof Error ? e.message : "Spark AI is temporarily unavailable.");
    } finally {
      setSending(false);
    }
  }

  return <div className="grid min-h-[min(760px,calc(100vh-170px))] overflow-hidden rounded-2xl border border-[#e5e0d6] bg-white shadow-[0_12px_42px_rgba(30,27,20,.06)] lg:grid-cols-[270px_minmax(0,1fr)]">
    <aside className="flex flex-col border-b border-[#eee9df] bg-[#f8f7f3] lg:border-b-0 lg:border-r">
      <div className="flex items-center justify-between border-b border-[#eae5da] px-4 py-4">
        <div><p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#9b7a3e]">Your workspace</p><p className="mt-1 text-sm font-bold text-[#24231e]">Conversations</p></div>
        <button onClick={() => { setMessages([]); createConversation().catch(e => setError(e.message)); }} className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1b1b17] text-[#e5c987] hover:bg-black" aria-label="New conversation"><Plus size={17}/></button>
      </div>
      <div className="max-h-44 space-y-1 overflow-y-auto p-2 lg:max-h-none lg:flex-1">
        {loading ? <p className="px-3 py-5 text-xs text-[#8c877e]">Loading your conversations…</p> : conversations.length ? conversations.map(item =>
          <div key={item.id} className={`group flex items-center gap-1 rounded-xl ${activeId === item.id ? "bg-[#eae4d7]" : "hover:bg-white"}`}>
            <button onClick={() => selectConversation(item.id)} className="min-w-0 flex-1 px-3 py-3 text-left">
              <span className="flex items-center gap-2 text-[11px] font-semibold text-[#35332d]"><MessageSquare size={13} className="shrink-0 text-[#a08043]"/><span className="truncate">{item.title}</span></span>
              <span className="mt-1 block pl-5 text-[9px] text-[#999388]">{new Date(item.updated_at).toLocaleDateString()}</span>
            </button>
            <button onClick={() => setDeleteTarget(item)} aria-label="Delete conversation" className="mr-2 rounded-lg p-2 text-[#aaa398] opacity-100 hover:bg-white hover:text-red-600 lg:opacity-0 lg:group-hover:opacity-100"><Trash2 size={13}/></button>
          </div>
        ) : <p className="px-3 py-5 text-xs leading-5 text-[#8c877e]">Your saved conversations will appear here.</p>}
      </div>
      <div className="hidden border-t border-[#eae5da] p-4 lg:block"><p className="text-[10px] leading-5 text-[#8c877e]">Your conversations are private to your founder account. You can delete them at any time.</p></div>
    </aside>

    <section className="flex min-h-[560px] min-w-0 flex-col">
      <header className="flex items-center gap-3 border-b border-[#eee9df] px-4 py-4 sm:px-6">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1b1b17] text-[#e5c987]"><Bot size={20}/></span>
        <div className="min-w-0 flex-1"><p className="text-sm font-bold text-[#24231e]">Spark AI</p><p className="mt-0.5 text-[10px] text-[#8c877e]">Your executive intelligence workspace</p></div>
        <span className="hidden items-center gap-1.5 rounded-full border border-[#e9e2d4] bg-[#faf8f2] px-3 py-1.5 text-[9px] font-bold text-[#8d713e] sm:flex"><Sparkles size={12}/> EXECUTIVE MODE</span>
      </header>

      <div ref={scrollRef} className="flex-1 space-y-5 overflow-y-auto px-4 py-6 sm:px-7">
        {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">{error}</div>}
        {!messages.length && <div className="mx-auto max-w-xl py-8 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#f4efe4] text-[#9a793f]"><Sparkles size={25}/></span>
          <p className="mt-5 text-[10px] font-extrabold uppercase tracking-[.2em] text-[#9b7a3e]">Spark Stack Academy</p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#24231e]">What are you working on today?</h2>
          <p className="mx-auto mt-2 max-w-md text-xs leading-6 text-[#858077]">Use Spark AI for executive briefings, strategic analysis, operational risk reviews and financial oversight. It provides decision support only; approvals and platform changes remain under your control.</p>
          <div className="mt-7 grid gap-2 text-left sm:grid-cols-2">{starters.map(item => <button key={item} onClick={() => sendMessage(undefined, item)} className="rounded-xl border border-[#e9e4da] bg-[#fdfcf9] px-4 py-3 text-[11px] font-medium text-[#514d43] transition hover:border-[#c7a968] hover:bg-[#faf7ef]">{item}</button>)}</div>
        </div>}
        {messages.map((message, index) => <div key={message.id || index} className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}>
          <div className={`max-w-[min(90%,720px)] rounded-2xl px-4 py-3 text-[13px] leading-6 ${message.role === "user" ? "rounded-br-md bg-[#1b1b17] text-white" : "rounded-bl-md border border-[#eee9df] bg-[#faf9f6] text-[#35332d]"}`}>
            {message.content ? <p className="whitespace-pre-wrap break-words">{message.content}</p> : <span className="inline-flex items-center gap-2 text-xs text-[#8c877e]"><RefreshCw size={13} className="animate-spin"/> Thinking…</span>}
          </div>
        </div>)}
      </div>

      {!enabled && <div className="border-t border-[#eadfc9] bg-[#fbf7ed] px-4 py-3 text-center text-[11px] leading-5 text-[#806735]">Spark AI is being prepared. Your saved conversations are available, but sending new messages is not enabled yet.</div>}
      <form onSubmit={sendMessage} className="border-t border-[#eee9df] bg-[#fdfcf9] p-3 sm:p-5">
        <div className="mx-auto flex max-w-4xl items-end gap-2 rounded-2xl border border-[#e5dfd2] bg-white p-2 shadow-sm focus-within:border-[#c7a968]">
          <textarea value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void sendMessage(); } }} rows={2} maxLength={4000} placeholder="Ask Spark AI about Academy operations…" className="max-h-36 min-h-[48px] flex-1 resize-y bg-transparent px-2 py-2 text-xs leading-5 text-[#292820] outline-none placeholder:text-[#aaa398]" disabled={sending || !enabled}/>
          <button type="submit" disabled={sending || !enabled || !draft.trim()} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#d7b66f] text-[#211b10] transition hover:bg-[#e2c783] disabled:cursor-not-allowed disabled:opacity-40" aria-label="Send message"><Send size={16}/></button>
        </div>
        <p className="mx-auto mt-2 max-w-4xl text-[9px] leading-4 text-[#a29c91]">Spark AI uses verified Academy-wide aggregate indicators. It does not receive learner identities, support message bodies, payment credentials or transaction amounts. Treat outputs as decision support and verify figures in source dashboards. Do not share passwords or payment details.</p>
        <p className="mx-auto mt-2 max-w-4xl text-center text-[9px] text-[#9b958a]"><a href="/privacy" className="underline underline-offset-2 hover:text-[#806735]">Privacy & AI data use</a></p>
      </form>
    </section>
    <AcademyConfirmDialog
      open={Boolean(deleteTarget)}
      onClose={() => setDeleteTarget(null)}
      onConfirm={() => { if (deleteTarget) void deleteConversation(deleteTarget.id); }}
      title="Delete saved conversation?"
      description="This permanently deletes the selected conversation and its saved messages. This action cannot be undone."
      confirmLabel="Delete conversation"
      tone="danger"
    />
  </div>;
}
