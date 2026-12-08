"use client";

import { useState } from "react";

type Props = {
  enabled: boolean;
  gateways: string[];
  credentialsReady: boolean;
  merchantApproved: boolean;
};

export function XdigitexProviderControls({ enabled: initialEnabled, gateways: initialGateways, credentialsReady, merchantApproved }: Props) {
  const [enabled, setEnabled] = useState(initialEnabled);
  const [gateways, setGateways] = useState(initialGateways);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const canActivate = credentialsReady && merchantApproved && gateways.length > 0;

  async function save(payload: Record<string, unknown>) {
    if (reason.trim().length < 10) { setError("Enter a reason of at least 10 characters."); return; }
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/founder/payments/xdigitex", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, reason: reason.trim() }),
      });
      const result = await response.json() as { error?: string; provider?: { enabled?: boolean; gateways?: string[] } };
      if (!response.ok || !result.provider) throw new Error(result.error || "Could not save provider settings.");
      setEnabled(result.provider.enabled === true);
      setGateways(result.provider.gateways ?? []);
      setReason("");
      setMessage("Payment provider settings saved and audit-logged.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save provider settings.");
    } finally { setBusy(false); }
  }

  return (
    <section className="rounded-xl border border-[#d8c9a8] bg-[#fbfaf7] p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#9a7940]">Founder control centre</p><h2 className="mt-2 text-lg font-semibold text-[#25241f]">Xdigitex payment controls</h2><p className="mt-1 max-w-2xl text-xs leading-5 text-[#77736b]">Control the Academy-side XDigi provider gate. Customers choose their available payment method on the central hosted Pay Link; every provider setting change is audit-logged.</p></div>
        <span className={enabled ? "rounded-full bg-emerald-50 px-3 py-1.5 text-[10px] font-bold text-emerald-800" : "rounded-full bg-[#eeeae2] px-3 py-1.5 text-[10px] font-bold text-[#716b60]"}>{enabled ? "Provider enabled" : "Provider disabled"}</span>
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {(["card", "mobile"] as const).map(gateway => {
          const active = gateways.includes(gateway);
          return <div key={gateway} className="flex items-center justify-between rounded-lg border border-[#e8e3d9] bg-white p-4">
            <div><p className="text-xs font-semibold capitalize text-[#292820]">{gateway === "card" ? "Card checkout" : "Mobile checkout"}</p><p className="mt-1 text-[10px] text-[#898377]">{active ? "Method selected" : "Method not selected"}</p></div>
            <button type="button" disabled={busy} onClick={() => save({ gateway, gatewayEnabled: !active })} className="rounded-md border border-[#d8c9a8] px-3 py-2 text-[10px] font-bold text-[#765b2f] disabled:opacity-50">{active ? "Disable" : "Enable"}</button>
          </div>;
        })}
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <div className="rounded-lg bg-white p-3"><p className="text-[9px] font-bold uppercase tracking-wider text-[#898377]">API credential</p><p className="mt-1 text-xs font-semibold">{credentialsReady ? "Configured" : "Missing"}</p></div>
        <div className="rounded-lg bg-white p-3"><p className="text-[9px] font-bold uppercase tracking-wider text-[#898377]">Merchant KYC</p><p className="mt-1 text-xs font-semibold">{merchantApproved ? "Approved" : "Approval not confirmed"}</p></div>
      </div>
      {!canActivate && <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[10px] leading-5 text-amber-900">Live activation is locked until merchant KYC approval is confirmed and the server-side Xdigitex API credential is configured. Disabling remains available.</p>}
      <label className="mt-4 block text-[10px] font-bold text-[#625d53]">Reason for change</label>
      <input value={reason} onChange={event => setReason(event.target.value)} maxLength={300} placeholder="e.g. Disable while merchant KYC is pending" className="mt-2 h-10 w-full rounded-md border border-[#e2ddd2] bg-white px-3 text-xs outline-none focus:border-[#a88a52]" />
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={busy || (enabled ? false : !canActivate)} onClick={() => save({ enabled: !enabled })} className={enabled ? "rounded-md border border-[#b9b2a5] px-4 py-2.5 text-[10px] font-bold text-[#5e594f] disabled:opacity-50" : "rounded-md bg-[#24231f] px-4 py-2.5 text-[10px] font-bold text-[#f3e4c3] disabled:opacity-50"}>{busy ? "Saving…" : enabled ? "Disable Xdigitex" : "Enable Xdigitex"}</button>
      </div>
      {message && <p role="status" className="mt-3 text-[10px] font-semibold text-emerald-800">{message}</p>}
      {error && <p role="alert" className="mt-3 text-[10px] font-semibold text-red-700">{error}</p>}
    </section>
  );
}
