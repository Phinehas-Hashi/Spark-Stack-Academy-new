"use client";

import { useState } from "react";
import { XdigitexServiceCheckout } from "@/components/student/XdigitexServiceCheckout";

type State = { status: "idle" | "starting" | "pending" | "succeeded"; checkoutRequestId?: string; message?: string; receipt?: string | null };

export function MpesaPaidServiceCheckout({ serviceType, itemId, amountKes, successHref, label }: {
  serviceType: "assessment" | "certificate" | "certificate_replacement";
  itemId: string;
  amountKes: number;
  successHref: string;
  label: string;
}) {
  const [phone, setPhone] = useState("");
  const [state, setState] = useState<State>({ status: "idle" });

  async function start(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState({ status: "starting" });
    try {
      const response = await fetch(
        serviceType === "assessment" ? "/api/payments/mpesa/assessment" :
        serviceType === "certificate" ? "/api/payments/mpesa/certificate" :
        "/api/payments/mpesa/certificate-replacement",
        { method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            [serviceType === "assessment" ? "quizId" : serviceType === "certificate" ? "enrollmentId" : "replacementRequestId"]: itemId,
            phone, idempotencyKey: crypto.randomUUID(),
          }) },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Payment could not be started.");
      setState({ status: "pending", checkoutRequestId: result.checkoutRequestId, message: result.message || "Approve the M-Pesa prompt on your phone." });
    } catch (error) {
      setState({ status: "idle", message: error instanceof Error ? error.message : "Payment could not be started." });
    }
  }

  async function check() {
    if (!state.checkoutRequestId) return;
    try {
      const response = await fetch("/api/payments/mpesa/status?checkoutRequestId=" + encodeURIComponent(state.checkoutRequestId), { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Status check failed.");
      if (result.status === "succeeded") setState({ status: "succeeded", receipt: result.provider_receipt, message: serviceType === "assessment" ? "Assessment access has been activated." : serviceType === "certificate" ? "Your certificate has been issued." : "Your replacement certificate has been issued." });
      else if (result.status === "failed" || result.status === "cancelled") setState({ status: "idle", message: result.status === "failed" ? "Payment failed. You can start a new attempt." : "Payment was cancelled. You can start a new attempt." });
      else setState({ ...state, message: "Awaiting Safaricom confirmation." });
    } catch (error) {
      setState({ ...state, message: error instanceof Error ? error.message : "Status check failed." });
    }
  }

  if (state.status === "succeeded") return <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3"><p className="text-xs font-bold text-emerald-900">Payment confirmed</p><p className="mt-1 text-[10px] text-emerald-800">{state.message}</p>{state.receipt && <p className="mt-1 text-[10px]">Receipt: {state.receipt}</p>}<a href={successHref} className="mt-2 inline-flex rounded-lg bg-[#1b1b18] px-3 py-2 text-[10px] font-bold text-white">Continue</a></div>;

  if (state.status === "pending") return <div className="mt-3 rounded-lg border border-[#e8e3d9] bg-[#faf8f3] p-3"><p className="text-xs font-semibold">Waiting for payment confirmation</p><p className="mt-1 text-[10px] text-[#77736b]">{state.message}</p><button type="button" onClick={check} className="mt-2 rounded-lg bg-[#1b1b18] px-3 py-2 text-[10px] font-bold text-white">Check payment</button></div>;

  return <div className="space-y-3">
    <div className="rounded-lg border border-[#eeeae2] p-3">
      <p className="text-[10px] font-bold uppercase tracking-wide text-[#8b857a]">M-Pesa</p>
      <form onSubmit={start} className="mt-3 space-y-2">
        <input value={phone} onChange={event => setPhone(event.target.value)} required inputMode="tel" placeholder="M-Pesa number e.g. 0712345678" className="h-10 w-full rounded-lg border border-[#e4dfd4] bg-white px-3 text-xs" />
        {state.message && <p role="alert" className="text-[10px] text-amber-800">{state.message}</p>}
        <button disabled={state.status === "starting"} className="h-10 w-full rounded-lg bg-[#dfc27f] text-[10px] font-bold text-[#211b10] disabled:opacity-50">{state.status === "starting" ? "Sending prompt…" : "Pay KSh " + amountKes.toLocaleString("en-KE") + " · " + label}</button>
      </form>
    </div>
    <div className="rounded-lg border border-[#eeeae2] p-3">
      <p className="text-[10px] font-bold uppercase tracking-wide text-[#8b857a]">Card or mobile money · Xdigitex</p>
      <XdigitexServiceCheckout orderType={serviceType} itemId={itemId} amountKes={amountKes} label={label} successHref={successHref} />
    </div>
  </div>;
}
