"use client";

import { useState } from "react";

export function MpesaPaymentReconcile({ checkoutRequestId }: { checkoutRequestId: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function queryProvider() {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/payments/mpesa/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ checkoutRequestId }),
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Safaricom query failed.");
      setMessage(result.final
        ? "Safaricom result: " + result.status + (result.providerResult ? " — " + result.providerResult : "")
        : "Still pending with Safaricom. " + (result.providerResult || "No final provider result yet."));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not query Safaricom.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="mt-2">
    <button type="button" disabled={busy} onClick={queryProvider}
      className="rounded-md border border-[#b99a5d] px-3 py-1.5 text-[10px] font-semibold text-[#725629] disabled:opacity-50">
      {busy ? "Querying Safaricom…" : "Query Safaricom"}
    </button>
    {message && <p role="status" className="mt-2 max-w-sm text-[10px] leading-4 text-[#77736b]">{message}</p>}
  </div>;
}
