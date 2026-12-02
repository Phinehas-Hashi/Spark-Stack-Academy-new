"use client";

import { useState } from "react";

type PlanKey = "premium_monthly" | "premium_annual";
type State = { status: "idle" | "starting" | "pending" | "succeeded" | "failed" | "cancelled"; checkoutRequestId?: string; message?: string; receipt?: string | null };

export function MpesaMembershipCheckout({ planKey, amountKes, label }: { planKey: PlanKey; amountKes: number; label: string }) {
  const [phone, setPhone] = useState("");
  const [state, setState] = useState<State>({ status: "idle" });

  async function start(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState({ status: "starting" });
    try {
      const response = await fetch("/api/payments/mpesa/membership", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planKey, phone, idempotencyKey: crypto.randomUUID() }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not start checkout.");
      setState({ status: "pending", checkoutRequestId: result.checkoutRequestId, message: result.message || "Complete the payment prompt on your phone." });
    } catch (error) {
      setState({ status: "idle", message: error instanceof Error ? error.message : "Payment could not be started." });
    }
  }

  async function checkStatus() {
    if (!state.checkoutRequestId) return;
    try {
      const response = await fetch("/api/payments/mpesa/status?checkoutRequestId=" + encodeURIComponent(state.checkoutRequestId), { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not check payment.");
      const status = result.status === "succeeded" ? "succeeded" : result.status === "cancelled" ? "cancelled" : result.status === "failed" ? "failed" : "pending";
      setState({
        status, checkoutRequestId: state.checkoutRequestId, receipt: result.provider_receipt,
        message: status === "succeeded" ? "Your Premium membership is now active."
          : status === "failed" ? "M-Pesa did not complete this payment. Start a new attempt."
          : status === "cancelled" ? "The payment was cancelled. You can try again."
          : "Payment is awaiting Safaricom confirmation.",
      });
    } catch (error) {
      setState({ ...state, message: error instanceof Error ? error.message : "Status check failed." });
    }
  }

  if (state.status === "succeeded") return <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
    <p className="text-sm font-bold text-emerald-900">Premium activated</p>
    <p className="mt-1 text-xs text-emerald-800">{state.message}</p>
    {state.receipt && <p className="mt-2 text-[11px] font-semibold text-emerald-900">Receipt: {state.receipt}</p>}
  </div>;

  if (state.status === "pending") return <div className="mt-4 rounded-xl border border-[#e9e4da] bg-[#faf8f3] p-4">
    <p className="text-xs font-bold text-[#28251e]">Waiting for payment confirmation</p>
    <p className="mt-1 text-xs leading-5 text-[#77736b]">{state.message}</p>
    <button type="button" onClick={checkStatus} className="mt-3 rounded-lg bg-[#1b1b18] px-4 py-2.5 text-xs font-bold text-white">Check payment status</button>
  </div>;

  return <form onSubmit={start} className="mt-4 space-y-3">
    <label className="block text-xs font-semibold text-[#4c4941]">M-Pesa phone number
      <input value={phone} onChange={event => setPhone(event.target.value)} required inputMode="tel" autoComplete="tel" placeholder="0712 345 678" className="mt-2 h-11 w-full rounded-lg border border-[#e4dfd4] bg-white px-3 text-sm outline-none focus:border-[#b99a5d]"/>
    </label>
    {state.message && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">{state.message}</p>}
    <button disabled={state.status === "starting"} className="h-11 w-full rounded-lg bg-[#dfc27f] text-xs font-bold text-[#211b10] disabled:opacity-60">
      {state.status === "starting" ? "Sending STK prompt…" : "Pay KSh " + amountKes.toLocaleString("en-KE") + " · " + label}
    </button>
    <p className="text-[10px] leading-4 text-[#969086]">Membership activates only after verified Safaricom payment confirmation.</p>
  </form>;
}
