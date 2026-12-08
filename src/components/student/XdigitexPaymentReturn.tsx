"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Status = "loading" | "pending" | "succeeded" | "failed" | "cancelled" | "reconciliation_required" | "missing";

export function XdigitexPaymentReturn() {
  const [reference, setReference] = useState("");
  const [returnHref, setReturnHref] = useState("/student");
  const [status, setStatus] = useState<Status>("loading");
  const [message, setMessage] = useState("Checking the provider's payment confirmation.");

  async function refresh(ref: string) {
    try {
      const response = await fetch("/api/payments/xdigitex/status?reference=" + encodeURIComponent(ref), { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Payment status could not be checked.");
      if (result.status === "succeeded" || result.status === "duplicate") {
        setStatus("succeeded");
        setMessage("Payment confirmed. Your Academy order has been fulfilled.");
      } else if (result.status === "failed" || result.status === "cancelled") {
        setStatus(result.status);
        setMessage("The provider reports that this payment did not complete.");
      } else if (result.status === "reconciliation_required") {
        setStatus("reconciliation_required");
        setMessage("This payment requires Academy reconciliation. Do not submit another payment for the same order.");
      } else {
        setStatus("pending");
        setMessage("Payment is not yet final. You can check again shortly.");
      }
    } catch (error) {
      setStatus("pending");
      setMessage(error instanceof Error ? error.message : "Payment status is temporarily unavailable.");
    }
  }

  useEffect(() => {
    const stored = sessionStorage.getItem("xdigitex:last-reference") || "";
    const savedHref = sessionStorage.getItem("xdigitex:last-return-href") || "";
    if (savedHref.startsWith("/") && !savedHref.startsWith("//")) setReturnHref(savedHref);
    if (!stored) {
      setStatus("missing");
      setMessage("No recent Xdigitex payment reference was found in this browser session.");
      return;
    }
    setReference(stored);
    void refresh(stored);
  }, []);

  return <section className="mx-auto mt-10 max-w-xl rounded-2xl border border-[#e9e4da] bg-white p-6 shadow-sm">
    <p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#9a7940]">Spark Stack Academy payments</p>
    <h1 className="mt-2 text-xl font-semibold text-[#28251e]">Payment confirmation</h1>
    <p className="mt-3 text-sm leading-6 text-[#77736b]">{message}</p>
    {reference && <p className="mt-3 break-all rounded-lg bg-[#faf8f3] p-3 text-[11px] text-[#746b5b]">Reference: {reference}</p>}
    {status === "loading" && <p className="mt-4 text-xs text-[#77736b]">Checking…</p>}
    {status === "pending" && reference && <button type="button" onClick={() => void refresh(reference)} className="mt-5 rounded-lg bg-[#1b1b18] px-4 py-3 text-xs font-bold text-white">Refresh payment status</button>}
    {status === "succeeded" && <p className="mt-4 rounded-lg bg-emerald-50 p-3 text-xs font-semibold text-emerald-900">Confirmed</p>}
    {status === "reconciliation_required" && <p className="mt-4 rounded-lg bg-amber-50 p-3 text-xs font-semibold text-amber-900">Reconciliation required</p>}
    <div className="mt-5 flex flex-wrap gap-3 text-xs font-semibold">
      <Link href={returnHref} className="text-[#8b6d38] underline">Continue to Academy</Link>
      <Link href="/student" className="text-[#8b6d38] underline">Student dashboard</Link>
    </div>
  </section>;
}
