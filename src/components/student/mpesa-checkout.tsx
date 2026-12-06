"use client";

import { useState } from "react";

type CheckoutState = {
  status: "idle" | "starting" | "pending" | "succeeded" | "failed" | "cancelled";
  checkoutRequestId?: string;
  receipt?: string | null;
  message?: string;
};

export function MpesaCheckout({ courseId, amountKes }: { courseId: string; amountKes: number }) {
  const [phone, setPhone] = useState("");
  const [state, setState] = useState<CheckoutState>({ status: "idle" });

  async function startPayment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState({ status: "starting" });
    try {
      const response = await fetch("/api/payments/mpesa/stk-push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId, phone, idempotencyKey: crypto.randomUUID() }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not start M-Pesa checkout.");
      setState({
        status: result.status === "succeeded" ? "succeeded" : "pending",
        checkoutRequestId: result.checkoutRequestId,
        message: result.message || "Safaricom accepted the request. Prompt delivery has not yet been confirmed.",
      });
    } catch (error) {
      setState({ status: "idle", message: error instanceof Error ? error.message : "Payment could not be started." });
    }
  }

  async function checkStatus() {
    if (!state.checkoutRequestId) return;
    try {
      const response = await fetch("/api/payments/mpesa/status?checkoutRequestId=" + encodeURIComponent(state.checkoutRequestId), { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not check payment status.");
      setState({
        status: result.status === "succeeded" ? "succeeded" : result.status === "cancelled" ? "cancelled" : result.status === "failed" ? "failed" : "pending",
        checkoutRequestId: state.checkoutRequestId,
        receipt: result.provider_receipt,
        message: result.status === "succeeded" ? "Payment confirmed. Your course access is now active."
          : result.status === "failed" ? "M-Pesa did not complete this payment. Start a new attempt."
          : result.status === "cancelled" ? "The payment was cancelled. You can try again."
          : "Payment is still awaiting Safaricom confirmation.",
      });
    } catch (error) {
      setState({ ...state, message: error instanceof Error ? error.message : "Status check failed." });
    }
  }

  async function checkSafaricom() {
    if (!state.checkoutRequestId) return;
    try {
      const response = await fetch("/api/payments/mpesa/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ checkoutRequestId: state.checkoutRequestId }),
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Safaricom could not be queried.");
      if (result.status === "cancelled" || result.status === "failed") {
        setState({
          status: result.status,
          checkoutRequestId: state.checkoutRequestId,
          message: result.providerResult || "Safaricom reports that this payment did not complete.",
        });
        return;
      }
      setState({
        ...state,
        status: "pending",
        message: result.providerResult || "Safaricom has not returned a final result. The payment remains pending.",
      });
    } catch (error) {
      setState({
        ...state,
        message: error instanceof Error ? error.message : "Safaricom query failed.",
      });
    }
  }

  if (state.status === "succeeded") {
    return <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
      <p className="text-sm font-bold text-emerald-900">Payment confirmed</p>
      <p className="mt-1 text-xs text-emerald-800">{state.message}</p>
      {state.receipt && <p className="mt-2 text-[11px] font-semibold text-emerald-900">M-Pesa receipt: {state.receipt}</p>}
      <a href={"/student/course-player?courseId=" + courseId} className="mt-3 inline-flex rounded-lg bg-[#1b1b18] px-4 py-2.5 text-xs font-bold text-white">Open course</a>
    </div>;
  }

  if (state.status === "pending") {
    return <div className="mt-5 rounded-xl border border-[#e9e4da] bg-[#faf8f3] p-4">
      <p className="text-sm font-bold text-[#28251e]">Waiting for M-Pesa confirmation</p>
      <p className="mt-1 text-xs leading-5 text-[#77736b]">{state.message}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={checkStatus} className="rounded-lg bg-[#1b1b18] px-4 py-2.5 text-xs font-bold text-white">Refresh Academy status</button>
        <button type="button" onClick={checkSafaricom} className="rounded-lg border border-[#b99a5d] px-4 py-2.5 text-xs font-bold text-[#725629]">Query Safaricom</button>
      </div>
    </div>;
  }

  return <form onSubmit={startPayment} className="mt-5 space-y-3">
    <label className="block text-xs font-semibold text-[#4c4941]">M-Pesa phone number
      <input value={phone} onChange={event => setPhone(event.target.value)} required inputMode="tel" autoComplete="tel" placeholder="0712 345 678" className="mt-2 h-11 w-full rounded-lg border border-[#e4dfd4] bg-white px-3 text-sm outline-none focus:border-[#b99a5d]" />
    </label>
    {state.message && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">{state.message}</p>}
    <button disabled={state.status === "starting"} className="h-11 w-full rounded-lg bg-[#dfc27f] text-xs font-bold text-[#211b10] disabled:opacity-60">
      {state.status === "starting" ? "Sending STK prompt…" : "Pay KSh " + amountKes.toLocaleString("en-KE") + " with M-Pesa"}
    </button>
    <p className="text-[10px] leading-4 text-[#969086]">You will receive a Safaricom prompt. Course access is activated only after verified payment confirmation.</p>
  </form>;
}
