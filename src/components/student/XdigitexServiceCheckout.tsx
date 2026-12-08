"use client";

import { useState } from "react";

type ServiceOrder = "assessment" | "certificate" | "certificate_replacement" | "subscription" | "digital_product" | "verification_plus";
type State = "idle" | "starting" | "pending" | "succeeded" | "failed" | "reconciliation_required";

export function XdigitexServiceCheckout({
  orderType, itemId, amountKes, label, successHref, planKey, institutionId,
}: {
  orderType: ServiceOrder;
  itemId?: string;
  amountKes: number;
  label: string;
  successHref: string;
  planKey?: "monthly" | "annual";
  institutionId?: string;
}) {
  const [gateway, setGateway] = useState<"card" | "mobile">("card");
  const [phone, setPhone] = useState("");
  const [reference, setReference] = useState("");
  const [state, setState] = useState<State>("idle");
  const [message, setMessage] = useState("");
  const [checkoutAmount, setCheckoutAmount] = useState(amountKes);

  async function start(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState("starting"); setMessage("");
    try {
      const response = await fetch("/api/payments/xdigitex/service-checkout", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderType, ...(itemId ? { itemId } : {}), gateway,
          ...(gateway === "mobile" ? { phone } : {}),
          ...(planKey ? { planKey } : {}), ...(institutionId ? { institutionId } : {}),
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Xdigitex checkout could not start.");
      if (!result.reference) throw new Error("The provider reference was not returned.");
      setReference(result.reference);
      if (Number.isSafeInteger(Number(result.amountKes)) && Number(result.amountKes) > 0) setCheckoutAmount(Number(result.amountKes));
      sessionStorage.setItem("xdigitex:last-reference", result.reference);
      sessionStorage.setItem("xdigitex:last-order-type", orderType);
      sessionStorage.setItem("xdigitex:last-return-href", successHref);
      if (gateway === "card") {
        if (typeof result.redirectUrl !== "string" || !result.redirectUrl.startsWith("https://")) throw new Error("The secure card checkout URL is invalid.");
        window.location.assign(result.redirectUrl);
        return;
      }
      setState("pending"); setMessage(result.message || "Complete the mobile-money prompt on your phone.");
    } catch (error) {
      setState("idle"); setMessage(error instanceof Error ? error.message : "Payment could not be started.");
    }
  }

  async function checkStatus() {
    if (!reference) return;
    try {
      const response = await fetch("/api/payments/xdigitex/status?reference=" + encodeURIComponent(reference), { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Payment status could not be checked.");
      if (result.status === "succeeded" || result.status === "duplicate") {
        setState("succeeded"); setMessage("Payment confirmed. Your Academy order is now fulfilled.");
      } else if (result.status === "failed" || result.status === "cancelled") {
        setState("failed"); setMessage("The provider reports that this payment did not complete. You can start a new attempt.");
      } else if (result.status === "reconciliation_required") {
        setState("reconciliation_required"); setMessage("This payment requires Academy reconciliation. Do not submit another payment for this order.");
      } else {
        setState("pending"); setMessage("Payment is still awaiting final confirmation.");
      }
    } catch (error) { setMessage(error instanceof Error ? error.message : "Payment status could not be checked."); }
  }

  if (state === "succeeded") return <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
    <p className="text-xs font-bold text-emerald-900">Payment confirmed</p>
    <p className="mt-1 text-[10px] text-emerald-800">{message}</p>
    <a href={successHref} className="mt-2 inline-flex rounded-lg bg-[#1b1b18] px-3 py-2 text-[10px] font-bold text-white">Continue</a>
  </div>;

  if (state === "pending" || state === "reconciliation_required") return <div className="mt-3 rounded-lg border border-[#e8e3d9] bg-[#faf8f3] p-3">
    <p className="text-xs font-semibold">{state === "pending" ? "Waiting for payment confirmation" : "Payment under reconciliation"}</p>
    <p className="mt-1 text-[10px] text-[#77736b]">{message}</p>
    <p className="mt-1 break-all text-[9px] text-[#898377]">Reference: {reference}</p>
    {state === "pending" && <button type="button" onClick={checkStatus} className="mt-2 rounded-lg bg-[#1b1b18] px-3 py-2 text-[10px] font-bold text-white">Check payment</button>}
  </div>;

  return <form onSubmit={start} className="mt-3 space-y-2">
    <div className="grid grid-cols-2 gap-2">
      <button type="button" onClick={() => setGateway("card")} aria-pressed={gateway === "card"} className={gateway === "card" ? "rounded-lg border border-[#b99a5d] bg-[#f8f3e8] p-2 text-[10px] font-bold text-[#5d4722]" : "rounded-lg border border-[#e4dfd4] bg-white p-2 text-[10px] font-semibold text-[#69645a]"}>Card</button>
      <button type="button" onClick={() => setGateway("mobile")} aria-pressed={gateway === "mobile"} className={gateway === "mobile" ? "rounded-lg border border-[#b99a5d] bg-[#f8f3e8] p-2 text-[10px] font-bold text-[#5d4722]" : "rounded-lg border border-[#e4dfd4] bg-white p-2 text-[10px] font-semibold text-[#69645a]"}>Mobile money</button>
    </div>
    {gateway === "mobile" && <label className="block text-[10px] font-semibold text-[#4c4941]">Phone number
      <input value={phone} onChange={event => setPhone(event.target.value)} required inputMode="tel" placeholder="+254712345678" pattern="\+[1-9][0-9]{7,14}" className="mt-1.5 h-10 w-full rounded-lg border border-[#e4dfd4] bg-white px-3 text-xs" />
    </label>}
    {message && state === "idle" && <p role="alert" className="text-[10px] text-amber-800">{message}</p>}
    {state === "failed" && <p role="alert" className="text-[10px] text-amber-800">{message}</p>}
    <button disabled={state === "starting"} className="h-10 w-full rounded-lg bg-[#dfc27f] text-[10px] font-bold text-[#211b10] disabled:opacity-50">
      {state === "starting" ? "Preparing secure checkout…" : "Pay KSh " + checkoutAmount.toLocaleString("en-KE") + " · " + label}
    </button>
    <p className="text-[9px] leading-4 text-[#969086]">Access is granted only after authenticated provider confirmation.</p>
  </form>;
}
