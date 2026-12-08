"use client";

import { useCallback, useEffect, useState } from "react";
import { XdigitexServiceCheckout } from "@/components/student/XdigitexServiceCheckout";

type Plan = { plan_key: "monthly" | "annual"; display_name: string; amount_kes: number; billing_interval: string; benefits: string[] };
type Subscription = { plan_key: string; status: string; current_period_end: string | null; benefits_snapshot?: string[] };
export function SparkVerifiedPlusCheckout({ institutionId, verified }: { institutionId?: string; verified: boolean }) {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [planKey, setPlanKey] = useState<"monthly" | "annual">("monthly");
  const [phone, setPhone] = useState("");
  const [checkoutId, setCheckoutId] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const query = institutionId ? "?institutionId=" + encodeURIComponent(institutionId) : "";
    const response = await fetch("/api/verification/plus-plans" + query, { credentials: "same-origin", cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Verified Plus plans could not be loaded.");
    setPlans(data.plans ?? []);
    setSubscription(data.subscription ?? null);
  }, [institutionId]);

  useEffect(() => {
    if (verified) void load().catch(e => setError(e instanceof Error ? e.message : "Verified Plus is unavailable."));
  }, [verified, load]);

  async function startCheckout() {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/payments/mpesa/verified-plus", {
        method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planKey, phone, idempotencyKey: crypto.randomUUID(), institutionId }),
      });
      const data = await response.json();
      if (!response.ok || !data.checkoutRequestId) throw new Error(data.error || "Verified Plus checkout could not start.");
      setCheckoutId(data.checkoutRequestId); setPaymentStatus("pending");
      setNotice(data.message || "M-Pesa prompt sent. Complete payment on your phone, then refresh the payment status.");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Verified Plus checkout could not start."); }
    finally { setBusy(false); }
  }

  async function refreshPayment() {
    if (!checkoutId) return;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/payments/mpesa/verified-plus/status?checkoutRequestId=" + encodeURIComponent(checkoutId), { credentials: "same-origin", cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Payment status could not be checked.");
      setPaymentStatus(data.status ?? "unknown");
      if (data.status === "succeeded") {
        setNotice("Verified Plus is active. Your badge will now display the Plus designation.");
        setCheckoutId("");
        await load();
      } else if (["failed", "cancelled", "reversed"].includes(data.status ?? "")) {
        setError("The M-Pesa payment did not complete. You can start a new checkout.");
        setCheckoutId("");
        await load();
      } else setNotice("Payment is still being processed. Refresh again shortly.");
    } catch (e) { setError(e instanceof Error ? e.message : "Payment status could not be checked."); }
    finally { setBusy(false); }
  }

  if (!verified) return null;
  return <section className="rounded-xl border border-[#e9e5dc] bg-white p-5 sm:p-6">
    <p className="text-[9px] font-extrabold uppercase tracking-[.2em] text-[#9a7940]">Optional subscription</p>
    <h2 className="mt-2 text-lg font-bold text-[#292820]">Verified Plus</h2>
    <p className="mt-1 text-xs leading-5 text-[#898377]">An optional subscription layered on active Basic Verified. Payment does not replace or guarantee verification approval.</p>
    {subscription?.status === "active" && <p className="mt-3 rounded-lg bg-[#edf6ef] p-3 text-xs text-[#356846]">{subscription.plan_key} subscription active until {subscription.current_period_end ? new Date(subscription.current_period_end).toLocaleDateString("en-KE") : "the current period ends"}. {subscription.benefits_snapshot?.length ? "Included: " + subscription.benefits_snapshot.join(" · ") : ""}</p>}
    {subscription?.status === "pending" && <p className="mt-3 rounded-lg bg-[#fff8eb] p-3 text-xs text-[#806331]">A Verified Plus payment is awaiting confirmation.</p>}
    {plans.length ? <div className="mt-4 grid gap-3 md:grid-cols-2">{plans.map(plan => <button key={plan.plan_key} type="button" onClick={() => setPlanKey(plan.plan_key)} className={"rounded-xl border p-4 text-left " + (planKey === plan.plan_key ? "border-[#b18c4e] bg-[#fbf8f0]" : "border-[#eee9e0]")}>
      <span className="text-[9px] font-extrabold uppercase tracking-[.16em] text-[#987638]">{plan.billing_interval === "month" ? "Monthly subscription" : "Annual subscription"}</span>
      <span className="mt-2 block text-xl font-semibold text-[#292820]">KSh {Number(plan.amount_kes).toLocaleString("en-KE")}</span>
      <span className="mt-1 block text-[10px] text-[#898377]">{plan.display_name}</span>
      {plan.benefits?.map((benefit, i) => <span key={i} className="mt-2 block text-[10px] text-[#6f695e]">• {benefit}</span>)}
    </button>)}</div> : <p className="mt-4 text-xs text-[#898377]">Verified Plus subscriptions are not currently available. The Founder has not activated a plan.</p>}
    {plans.length > 0 && <div className="mt-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
      <label className="block text-[10px] font-semibold text-[#716b60]">M-Pesa phone number<input value={phone} onChange={e => setPhone(e.target.value)} placeholder="0712345678" inputMode="tel" className="mt-1.5 w-full rounded-lg border border-[#e4ded2] px-3 py-2.5 text-xs" /></label>
      <button type="button" disabled={busy || !phone.trim() || subscription?.status === "pending"} onClick={() => void startCheckout()} className="rounded-lg bg-[#252621] px-5 py-3 text-[11px] font-bold text-white disabled:opacity-50">{busy ? "Processing…" : "Subscribe with M-Pesa"}</button>
    </div>}
    {plans.length > 0 && !checkoutId && subscription?.status !== "pending" && <div className="mt-4 border-t border-[#eee9e0] pt-4"><p className="text-[10px] font-bold uppercase tracking-wide text-[#8b857a]">Card or mobile money · Xdigitex</p><XdigitexServiceCheckout orderType="verification_plus" amountKes={Number(plans.find(plan => plan.plan_key === planKey)?.amount_kes || 0)} label={"Verified Plus " + planKey} planKey={planKey} institutionId={institutionId} successHref={institutionId ? "/institution" : "/student"}/></div>}
    {checkoutId && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#eee9e0] p-3"><p className="text-[10px] text-[#898377]">Payment status: {paymentStatus}</p><button type="button" disabled={busy} onClick={() => void refreshPayment()} className="rounded-md border border-[#e5dfd3] px-3 py-2 text-[10px] font-bold text-[#625d53]">Refresh payment status</button></div>}
    {error && <p role="alert" className="mt-3 rounded-lg bg-[#fff6f4] p-3 text-xs text-[#98473d]">{error}</p>}
    {notice && <p role="status" className="mt-3 rounded-lg bg-[#f3faf4] p-3 text-xs text-[#356846]">{notice}</p>}
    <p className="mt-3 text-[10px] leading-5 text-[#989185]">M-Pesa subscriptions are renewed by initiating a new payment at the end of each billing period. Basic Verified remains subject to its annual validity and Founder review authority.</p>
  </section>;
}
