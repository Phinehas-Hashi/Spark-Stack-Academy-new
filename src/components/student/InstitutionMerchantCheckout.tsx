"use client";
import { useState } from "react";
type Checkout = { order: { id: string; amount_kes: number; status: string; expires_at: string }; settlement: { recipient: string; provider: string; accountType: string; merchantNumber: string; accountReference: string | null; amountKes: number; paymentReference: string; instructions: string }; note: string };
export function InstitutionMerchantCheckout({ courseId, institutionName }: { courseId: string; institutionName: string }) {
  const [phone, setPhone] = useState("");
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  async function begin() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/institution/merchant-orders", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId, idempotencyKey: crypto.randomUUID() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Institution checkout is unavailable.");
      setCheckout(data as Checkout);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not create payment instructions."); }
    finally { setLoading(false); }
  }
  return <div className="mt-5 space-y-3">
    {!checkout ? <button type="button" onClick={() => void begin()} disabled={loading} className="h-11 w-full rounded-lg bg-[#1b1b18] text-xs font-bold text-white disabled:opacity-50">{loading ? "Preparing instructions…" : "Pay institution directly"}</button> :
      <div className="rounded-xl border border-[#e7e1d4] bg-[#faf8f2] p-4">
        <p className="text-[9px] font-extrabold uppercase tracking-[.18em] text-[#92713b]">Direct merchant settlement</p>
        <p className="mt-2 text-sm font-bold">{checkout.settlement.recipient}</p>
        <p className="mt-1 text-[10px] text-[#77736b]">{institutionName} receives this payment directly. The Academy does not hold the course proceeds.</p>
        <div className="mt-3 space-y-2 border-y border-[#e8e1d3] py-3 text-xs">
          <div className="flex justify-between gap-3"><span className="text-[#898377]">Pay via</span><b>M-Pesa {checkout.settlement.accountType.toUpperCase()}</b></div>
          <div className="flex justify-between gap-3"><span className="text-[#898377]">Merchant number</span><b>{checkout.settlement.merchantNumber}</b></div>
          {checkout.settlement.accountReference && <div className="flex justify-between gap-3"><span className="text-[#898377]">Account reference</span><b>{checkout.settlement.accountReference}</b></div>}
          <div className="flex justify-between gap-3"><span className="text-[#898377]">Amount</span><b>KSh {checkout.settlement.amountKes.toLocaleString("en-KE")}</b></div>
          <div className="flex justify-between gap-3"><span className="text-[#898377]">Order reference</span><b>{checkout.settlement.paymentReference}</b></div>
        </div>
        <p className="mt-3 text-[10px] leading-5 text-[#77736b]">{checkout.settlement.instructions} Keep the M-Pesa receipt. Institution finance must reconcile the payment before course access is activated.</p>
        <p className="mt-2 text-[10px] text-[#9a7940]">Order expires {new Date(checkout.order.expires_at).toLocaleString("en-KE")}</p>
      </div>}
    {error && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-[10px] text-amber-800">{error}</p>}
  </div>;
}
