"use client";

import { useState } from "react";

type PlanKey = "premium_monthly" | "premium_annual";
type OrderType = "course" | "membership";
type PaymentState = "idle" | "starting" | "pending" | "succeeded" | "failed" | "cancelled" | "reconciliation_required";

export function XdigitexCheckout({
  orderType,
  amountKes,
  courseId,
  planKey,
  label,
}: {
  orderType: OrderType;
  amountKes: number;
  courseId?: string;
  planKey?: PlanKey;
  label: string;
}) {
  const [gateway, setGateway] = useState<"card" | "mobile">("card");
  const [phone, setPhone] = useState("");
  const [reference, setReference] = useState("");
  const [state, setState] = useState<PaymentState>("idle");
  const [message, setMessage] = useState("");

  async function start(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState("starting");
    setMessage("");
    try {
      const response = await fetch("/api/payments/xdigitex/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderType,
          ...(courseId ? { courseId } : {}),
          ...(planKey ? { planKey } : {}),
          gateway,
          ...(gateway === "mobile" ? { phone } : {}),
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not start Xdigitex checkout.");
      if (!result.reference) throw new Error("The provider reference was not returned.");
      setReference(result.reference);
      sessionStorage.setItem("xdigitex:last-reference", result.reference);
      sessionStorage.setItem("xdigitex:last-order-type", orderType);
      sessionStorage.setItem("xdigitex:last-return-href", orderType === "course" && courseId ? "/student/course-player?courseId=" + courseId : "/student");
      if (gateway === "card") {
        if (typeof result.redirectUrl !== "string" || !result.redirectUrl.startsWith("https://")) {
          throw new Error("The secure card checkout URL is invalid.");
        }
        window.location.assign(result.redirectUrl);
        return;
      }
      setState("pending");
      setMessage(result.message || "Complete the mobile-money prompt on your phone.");
    } catch (error) {
      setState("idle");
      setMessage(error instanceof Error ? error.message : "Payment could not be started.");
    }
  }

  async function checkStatus() {
    if (!reference) return;
    try {
      const response = await fetch("/api/payments/xdigitex/status?reference=" + encodeURIComponent(reference), { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not check payment status.");
      if (result.status === "succeeded" || result.status === "duplicate") {
        setState("succeeded");
        setMessage("Payment confirmed. Your Academy access is now active.");
      } else if (result.status === "failed" || result.status === "cancelled") {
        setState(result.status);
        setMessage("The provider reports that this payment did not complete. You can start a new attempt.");
      } else if (result.status === "reconciliation_required") {
        setState("reconciliation_required");
        setMessage("The payment requires Academy reconciliation. Do not submit another payment for this order.");
      } else {
        setState("pending");
        setMessage("Payment is still awaiting final confirmation.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Payment status could not be checked.");
    }
  }

  if (state === "succeeded") return <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
    <p className="text-sm font-bold text-emerald-900">Payment confirmed</p>
    <p className="mt-1 text-xs text-emerald-800">{message}</p>
    {orderType === "course" && courseId && <a href={"/student/course-player?courseId=" + courseId} className="mt-3 inline-flex rounded-lg bg-[#1b1b18] px-4 py-2.5 text-xs font-bold text-white">Open course</a>}
  </div>;

  if (state === "pending" || state === "reconciliation_required") return <div className="mt-5 rounded-xl border border-[#e9e4da] bg-[#faf8f3] p-4">
    <p className="text-sm font-bold text-[#28251e]">{state === "pending" ? "Waiting for payment confirmation" : "Payment under reconciliation"}</p>
    <p className="mt-1 text-xs leading-5 text-[#77736b]">{message}</p>
    <p className="mt-2 break-all text-[10px] text-[#8a806e]">Reference: {reference}</p>
    {state === "pending" && <button type="button" onClick={checkStatus} className="mt-3 rounded-lg bg-[#1b1b18] px-4 py-2.5 text-xs font-bold text-white">Check payment status</button>}
  </div>;

  return <form onSubmit={start} className="mt-5 space-y-3">
    <div className="grid grid-cols-2 gap-2">
      <button type="button" onClick={() => setGateway("card")} aria-pressed={gateway === "card"} className={gateway === "card" ? "rounded-lg border border-[#b99a5d] bg-[#f8f3e8] p-3 text-left text-xs font-bold text-[#5d4722]" : "rounded-lg border border-[#e4dfd4] bg-white p-3 text-left text-xs font-semibold text-[#69645a]"}>Card · Visa / Mastercard</button>
      <button type="button" onClick={() => setGateway("mobile")} aria-pressed={gateway === "mobile"} className={gateway === "mobile" ? "rounded-lg border border-[#b99a5d] bg-[#f8f3e8] p-3 text-left text-xs font-bold text-[#5d4722]" : "rounded-lg border border-[#e4dfd4] bg-white p-3 text-left text-xs font-semibold text-[#69645a]"}>Mobile money</button>
    </div>
    {gateway === "mobile" && <label className="block text-xs font-semibold text-[#4c4941]">Mobile money phone number
      <input value={phone} onChange={event => setPhone(event.target.value)} required inputMode="tel" autoComplete="tel" placeholder="+254712345678" pattern="\\+[1-9][0-9]{7,14}" className="mt-2 h-11 w-full rounded-lg border border-[#e4dfd4] bg-white px-3 text-sm outline-none focus:border-[#b99a5d]" />
      <span className="mt-1 block text-[10px] font-normal text-[#969086]">Include the country code in international format.</span>
    </label>}
    {message && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">{message}</p>}
    <button disabled={state === "starting"} className="h-11 w-full rounded-lg bg-[#dfc27f] text-xs font-bold text-[#211b10] disabled:opacity-60">
      {state === "starting" ? "Preparing secure checkout…" : "Pay KSh " + amountKes.toLocaleString("en-KE") + " · " + label}
    </button>
    <p className="text-[10px] leading-4 text-[#969086]">Card and mobile-money payments are confirmed against the provider&apos;s authenticated status service before access is granted.</p>
  </form>;
}
