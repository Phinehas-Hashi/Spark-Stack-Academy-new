"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, AlertTriangle, Cpu, DollarSign, RefreshCw, Save, ShieldAlert, ShieldCheck, Zap } from "lucide-react";

type Settings = {
  enabled: boolean;
  emergencyStop: boolean;
  modelId: string;
  modelBenchmarkPassed: boolean;
  modelPrivacyReviewed: boolean;
  dailyBudgetUsdCents: number;
  monthlyBudgetUsdCents: number;
  dailyRequestsPerStudent: number;
  requestsPerMinutePerStudent: number;
  maxOutputTokens: number;
  studentAccessEnabled: boolean;
  instructorAccessEnabled: boolean;
  institutionAccessEnabled: boolean;
  conversationRetentionDays: number;
};
type UsagePeriod = { requests: number; inputTokens: number; outputTokens: number; spendUsd: number | null; unpricedRequests: number };
type GatewayModel = { id: string; name: string; description: string; contextWindow: number | null; maxTokens: number | null; inputPricePerToken: string | null; outputPricePerToken: string | null };
type Usage = { daily: UsagePeriod; monthly: UsagePeriod; recent: { id: string; learner: string; model: string; provider: string | null; inputTokens: number; outputTokens: number; costUsd: number | null; outcome: string; latencyMs: number | null; createdAt: string }[] };

const defaults: Settings = { enabled: false, emergencyStop: true, modelId: "", modelBenchmarkPassed: false, modelPrivacyReviewed: false, dailyBudgetUsdCents: 100, monthlyBudgetUsdCents: 1000, dailyRequestsPerStudent: 15, requestsPerMinutePerStudent: 3, maxOutputTokens: 1000, studentAccessEnabled: false, instructorAccessEnabled: false, institutionAccessEnabled: false, conversationRetentionDays: 30 };
const money = (value: number | null) => value === null ? "Pending cost data" : "$" + value.toFixed(4);
const fieldClass = "mt-2 w-full rounded-xl border border-[#e8e2d6] bg-white px-3 py-2.5 text-sm text-[#26251f] outline-none focus:border-[#b99553]";
const toggleRows: { key: "enabled" | "emergencyStop" | "studentAccessEnabled"; title: string; detail: string }[] = [
  { key: "enabled", title: "Founder approval switch", detail: "Authorises Spark AI only when the deployment-level gate is also enabled." },
  { key: "emergencyStop", title: "Emergency shutdown", detail: "Blocks new model requests immediately. This switch takes precedence over all other settings." },
  { key: "studentAccessEnabled", title: "Student tutor access", detail: "Allows eligible enrolled learners to use the course tutor." },
];

export function FounderSparkAIControlCentre() {
  const [settings, setSettings] = useState<Settings>(defaults);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [models, setModels] = useState<GatewayModel[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [deploymentGate, setDeploymentGate] = useState(false);
  const [gatewayAuth, setGatewayAuth] = useState(false);
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [settingsResponse, usageResponse, modelsResponse] = await Promise.all([
        fetch("/api/founder/settings", { cache: "no-store" }),
        fetch("/api/founder/spark-ai/usage", { cache: "no-store" }),
        fetch("/api/founder/spark-ai/models", { cache: "no-store" }),
      ]);
      const settingsData = await settingsResponse.json();
      if (!settingsResponse.ok) throw new Error(settingsData.error || "Could not load AI policy.");
      const configured = { ...defaults, ...(settingsData.configuration?.spark_ai ?? {}) } as Settings;
      setSettings(configured);
      setDeploymentGate(Boolean(settingsData.environment?.sparkAiDeploymentGate));
      setGatewayAuth(Boolean(settingsData.environment?.aiGatewayAuth));
      if (usageResponse.ok) {
        const usageData = await usageResponse.json();
        setUsage(usageData);
      } else {
        setUsage(null);
      }
      if (modelsResponse.ok) {
        const modelData = await modelsResponse.json();
        setModels(modelData.models ?? []);
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load Spark AI controls.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  function update<K extends keyof Settings>(key: K, value: Settings[K]) {
    setSettings((current) => ({ ...current, [key]: value }));
  }

  async function save() {
    if (reason.trim().length < 10) { setError("Enter a reason of at least 10 characters."); return; }
    if (settings.modelId && !/^[a-z0-9._-]+\/[a-z0-9._-]+$/i.test(settings.modelId.trim())) {
      setError("Model ID must use the exact provider/model format from the Gateway catalogue."); return;
    }
    if (settings.enabled && (settings.emergencyStop || !settings.studentAccessEnabled || !settings.modelId.trim())) {
      setError("To enable Spark AI, clear emergency shutdown, enable student access and select an approved model."); return;
    }
    if (settings.enabled && !window.confirm("Enable Spark AI under the current budgets and learner limits? This will permit model requests only if the deployment gate is also enabled.")) return;
    setSaving(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/founder/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ section: "spark_ai", value: settings, reason }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save Spark AI policy.");
      setMessage(data.message || "Spark AI governance settings saved.");
      setReason("");
      await load();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save Spark AI policy.");
    } finally { setSaving(false); }
  }

  async function refreshUsage() {
    setRefreshing(true);
    try {
      const response = await fetch("/api/founder/spark-ai/usage", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Usage ledger unavailable.");
      setUsage(data);
    } catch (refreshError) { setError(refreshError instanceof Error ? refreshError.message : "Could not refresh usage."); }
    finally { setRefreshing(false); }
  }

  const dailySpend = usage?.daily.spendUsd;
  const monthlySpend = usage?.monthly.spendUsd;
  const dailyLimit = settings.dailyBudgetUsdCents / 100;
  const monthlyLimit = settings.monthlyBudgetUsdCents / 100;
  const liveReady = deploymentGate && gatewayAuth;
  const approved = settings.enabled && !settings.emergencyStop && settings.studentAccessEnabled && Boolean(settings.modelId.trim()) && settings.modelBenchmarkPassed && settings.modelPrivacyReviewed;
  const status = settings.emergencyStop ? "Emergency stop engaged" : !settings.enabled ? "Founder disabled" : !settings.studentAccessEnabled ? "Student access disabled" : !settings.modelId ? "Model not selected" : !settings.modelBenchmarkPassed ? "Model benchmark pending" : !settings.modelPrivacyReviewed ? "Privacy review pending" : !liveReady ? "Deployment gate not ready" : "Policy approved";

  if (loading) return <div className="rounded-2xl border border-[#e9e5dc] bg-white p-8 text-sm text-[#77736b]">Loading Spark AI governance controls…</div>;

  return <div className="space-y-6">
    <header className="rounded-2xl bg-[#191a1b] p-6 text-white sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><p className="text-[10px] font-extrabold uppercase tracking-[.22em] text-[#dfc17e]">Founder · Intelligence governance</p><h2 className="mt-2 text-3xl font-semibold tracking-tight">Spark AI Control Centre</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-white/60">Manage model access, learner quotas, spending ceilings and emergency controls. No provider credentials are displayed or stored here.</p></div>
        <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3"><p className="text-[9px] font-bold uppercase tracking-[.18em] text-white/45">Policy status</p><p className="mt-1 text-sm font-semibold text-[#e9d49f]">{status}</p></div>
      </div>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-white/10 bg-white/5 p-4"><div className="flex items-center gap-2 text-xs font-semibold"><ShieldCheck size={15}/> Deployment gate</div><p className="mt-2 text-sm">{deploymentGate ? "Enabled in deployment environment" : "Disabled — SPARK_AI_ENABLED is not true"}</p></div>
        <div className="rounded-xl border border-white/10 bg-white/5 p-4"><div className="flex items-center gap-2 text-xs font-semibold"><Zap size={15}/> Gateway authentication</div><p className="mt-2 text-sm">{gatewayAuth ? "Server credential detected" : "No Gateway credential detected"}</p></div>
      </div>
    </header>

    {(error || message) && <div role="status" className={"rounded-xl border p-4 text-sm " + (error ? "border-rose-200 bg-rose-50 text-rose-800" : "border-emerald-200 bg-emerald-50 text-emerald-800")}>{error || message}</div>}
    {!usage && <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-900"><AlertTriangle size={17} className="shrink-0"/>Usage ledger is not available yet. Apply the Spark AI governance database migration before enabling model access.</div>}

    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[
        { label: "Today's spend", value: money(usage?.daily.spendUsd ?? null), note: usage ? usage.daily.requests + " requests" : "Ledger pending", icon: DollarSign },
        { label: "Month-to-date spend", value: money(usage?.monthly.spendUsd ?? null), note: usage ? usage.monthly.requests + " requests" : "Ledger pending", icon: Activity },
        { label: "Input tokens · today", value: (usage?.daily.inputTokens ?? 0).toLocaleString(), note: (usage?.daily.outputTokens ?? 0).toLocaleString() + " output tokens", icon: Cpu },
        { label: "Unpriced requests", value: String(usage?.monthly.unpricedRequests ?? 0), note: "Must be reconciled before hard spend enforcement", icon: AlertTriangle },
      ].map((item) => <article key={item.label} className="rounded-xl border border-[#e9e5dc] bg-white p-5"><item.icon size={17} className="text-[#a78345]"/><p className="mt-4 text-[10px] font-bold uppercase tracking-[.14em] text-[#898377]">{item.label}</p><p className="mt-1 text-2xl font-semibold text-[#292820]">{item.value}</p><p className="mt-1 text-[10px] text-[#99948a]">{item.note}</p></article>)}
    </section>

    <section className="grid gap-5 xl:grid-cols-[1.1fr_.9fr]">
      <article className="rounded-xl border border-[#e9e5dc] bg-white p-5 sm:p-6">
        <div className="flex items-center gap-2"><ShieldAlert size={17} className="text-[#a78345]"/><h3 className="text-base font-semibold">Access and emergency controls</h3></div>
        <div className="mb-5 grid gap-2 sm:grid-cols-2">
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-amber-800">Model quality benchmark</p><p className="mt-1 text-xs font-semibold text-amber-900">{settings.modelBenchmarkPassed ? "Passed" : "Pending — AI stays locked"}</p></div>
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-amber-800">Provider privacy review</p><p className="mt-1 text-xs font-semibold text-amber-900">{settings.modelPrivacyReviewed ? "Passed" : "Pending — AI stays locked"}</p></div>
        </div>
        <div className="mt-5 divide-y divide-[#f0ede7]">
          {toggleRows.map((item) => <label key={item.key} className="flex cursor-pointer items-start justify-between gap-4 py-4 first:pt-0 last:pb-0"><span><span className="block text-sm font-semibold text-[#37342d]">{item.title}</span><span className="mt-1 block max-w-lg text-xs leading-5 text-[#898377]">{item.detail}</span></span><input type="checkbox" checked={settings[item.key]} onChange={(event) => update(item.key, event.target.checked)} className="mt-1 h-4 w-4 accent-[#a78345]"/></label>)}
        </div>
        <div className="mt-6">
          <div className="flex items-center justify-between gap-3"><label className="text-xs font-semibold text-[#514b40]">Approved model</label><button type="button" onClick={async () => { setLoadingModels(true); try { const response = await fetch("/api/founder/spark-ai/models", { cache: "no-store" }); const data = await response.json(); if (!response.ok) throw new Error(data.error || "Model catalogue unavailable."); setModels(data.models ?? []); } catch (modelError) { setError(modelError instanceof Error ? modelError.message : "Could not load models."); } finally { setLoadingModels(false); } }} disabled={loadingModels} className="text-[10px] font-semibold text-[#987638] disabled:opacity-50">{loadingModels ? "Loading catalogue…" : "Refresh live catalogue"}</button></div>
          <select value={settings.modelId} onChange={(event) => update("modelId", event.target.value)} className={fieldClass}>
            <option value="">Choose a Gateway language model</option>
            {settings.modelId && !models.some((item) => item.id === settings.modelId) && <option value={settings.modelId}>{settings.modelId} · saved selection</option>}
            {models.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.id}</option>)}
          </select>
          {settings.modelId && models.find((item) => item.id === settings.modelId) && <p className="mt-2 text-[10px] leading-5 text-[#77736b]">Input: {models.find((item) => item.id === settings.modelId)?.inputPricePerToken ?? "Not listed"} USD/token · Output: {models.find((item) => item.id === settings.modelId)?.outputPricePerToken ?? "Not listed"} USD/token</p>}
          <p className="mt-1 text-[10px] leading-5 text-[#99948a]">Catalogue entries are live. Selection does not mean the model has passed the Academy&apos;s educational quality, privacy or cost benchmark.</p>
        </div>
      </article>
      <article className="rounded-xl border border-[#e9e5dc] bg-white p-5 sm:p-6">
        <div className="flex items-center gap-2"><DollarSign size={17} className="text-[#a78345]"/><h3 className="text-base font-semibold">Spending ceilings</h3></div>
        <div className="mt-5 space-y-4">
          <label className="block text-xs font-semibold text-[#514b40]">Daily maximum (USD)<input type="number" min="0.01" max="1000" step="0.01" value={(settings.dailyBudgetUsdCents / 100).toFixed(2)} onChange={(event) => update("dailyBudgetUsdCents", Math.round(Number(event.target.value) * 100))} className={fieldClass}/></label>
          <label className="block text-xs font-semibold text-[#514b40]">Monthly maximum (USD)<input type="number" min="0.01" max="10000" step="0.01" value={(settings.monthlyBudgetUsdCents / 100).toFixed(2)} onChange={(event) => update("monthlyBudgetUsdCents", Math.round(Number(event.target.value) * 100))} className={fieldClass}/></label>
          <div className="space-y-2 pt-2"><div className="flex justify-between text-[10px] text-[#898377]"><span>Daily budget consumption</span><span>{dailySpend === null || dailySpend === undefined ? "Unmeasured" : Math.min(100, dailySpend / dailyLimit * 100).toFixed(1) + "%"}</span></div><div className="h-2 overflow-hidden rounded-full bg-[#f1eee7]"><div className="h-full rounded-full bg-[#b99553]" style={{ width: dailySpend === null || dailySpend === undefined ? "0%" : Math.min(100, dailySpend / dailyLimit * 100) + "%" }}/></div></div>
          <div className="space-y-2"><div className="flex justify-between text-[10px] text-[#898377]"><span>Monthly budget consumption</span><span>{monthlySpend === null || monthlySpend === undefined ? "Unmeasured" : Math.min(100, monthlySpend / monthlyLimit * 100).toFixed(1) + "%"}</span></div><div className="h-2 overflow-hidden rounded-full bg-[#f1eee7]"><div className="h-full rounded-full bg-[#b99553]" style={{ width: monthlySpend === null || monthlySpend === undefined ? "0%" : Math.min(100, monthlySpend / monthlyLimit * 100) + "%" }}/></div></div>
          <p className="text-[10px] leading-5 text-[#99948a]">Spend is measured in USD from Gateway generation records. A request that cannot be priced must not be treated as free.</p>
        </div>
      </article>
    </section>

    <section className="rounded-xl border border-[#e9e5dc] bg-white p-5 sm:p-6">
      <div className="flex items-center gap-2"><Activity size={17} className="text-[#a78345]"/><h3 className="text-base font-semibold">Learner quotas and response limits</h3></div>
      <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[
          ["Daily requests per learner","dailyRequestsPerStudent",1,500],
          ["Requests per minute per learner","requestsPerMinutePerStudent",1,30],
          ["Maximum response tokens","maxOutputTokens",128,4000],
        ].map(([label,key,min,max]) => <label key={String(key)} className="block text-xs font-semibold text-[#514b40]">{String(label)}<input type="number" min={Number(min)} max={Number(max)} step="1" value={settings[key as keyof Settings] as number} onChange={(event) => update(key as keyof Settings, Number(event.target.value) as never)} className={fieldClass}/></label>)}
      </div>
      <p className="mt-4 text-[10px] leading-5 text-[#99948a]">Instructor and institution access remain disabled and are not implemented in this release. Conversation retention remains fixed at 30 days.</p>
    </section>

    <section className="rounded-xl border border-[#e9e5dc] bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-base font-semibold">Recent AI activity</h3><p className="mt-1 text-xs text-[#898377]">Operational metadata only. Student prompts and private conversation content are never shown here.</p></div><button type="button" onClick={() => void refreshUsage()} disabled={refreshing} className="inline-flex items-center gap-2 rounded-lg border border-[#e8e2d6] px-3 py-2 text-xs font-semibold text-[#5e574a] disabled:opacity-50"><RefreshCw size={13} className={refreshing ? "animate-spin" : ""}/> Refresh</button></div>
      <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[720px] text-left text-xs"><thead className="border-b border-[#eeeae2] text-[10px] uppercase tracking-wider text-[#99948a]"><tr><th className="py-3 pr-3">Time</th><th className="py-3 pr-3">Learner ID</th><th className="py-3 pr-3">Model</th><th className="py-3 pr-3">Tokens</th><th className="py-3 pr-3">Cost</th><th className="py-3">Outcome</th></tr></thead><tbody>{usage?.recent.map((row) => <tr key={row.id} className="border-b border-[#f3f0ea] last:border-0"><td className="py-3 pr-3 text-[#77736b]">{new Date(row.createdAt).toLocaleString("en-KE")}</td><td className="py-3 pr-3 font-mono text-[10px] text-[#77736b]">{row.learner.slice(0, 8)}…</td><td className="py-3 pr-3">{row.model}</td><td className="py-3 pr-3 tabular-nums">{row.inputTokens.toLocaleString()} / {row.outputTokens.toLocaleString()}</td><td className="py-3 pr-3">{money(row.costUsd)}</td><td className="py-3"><span className="rounded-full bg-[#f6f3ec] px-2 py-1 text-[10px]">{row.outcome}</span></td></tr>)}</tbody></table>{!usage?.recent.length && <p className="py-8 text-center text-xs text-[#99948a]">No usage records have been recorded.</p>}</div>
    </section>

    <section className="rounded-xl border border-[#e9e5dc] bg-white p-5 sm:p-6">
      <h3 className="text-base font-semibold">Save governance policy</h3><p className="mt-1 text-xs leading-5 text-[#898377]">Every change is recorded in Founder configuration history. Enabling Spark AI still requires a tested model, a migrated usage ledger, and a deployment-level gate.</p>
      <label className="mt-4 block text-xs font-semibold text-[#514b40]">Reason for this change<textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={3} maxLength={500} placeholder="Explain why this policy is being changed…" className={fieldClass}/></label>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><span className="text-[10px] text-[#99948a]">Current policy: {approved ? "Approved at Founder level" : "Not authorised for model access"}</span><button type="button" onClick={() => void save()} disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-[#1b1b18] px-5 py-3 text-xs font-semibold text-white disabled:opacity-50"><Save size={14}/>{saving ? "Saving…" : "Save AI policy"}</button></div>
    </section>
  </div>;
}
