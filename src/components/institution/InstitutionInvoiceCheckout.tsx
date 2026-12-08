"use client";

import { XdigitexServiceCheckout } from "@/components/student/XdigitexServiceCheckout";

export function InstitutionInvoiceCheckout({invoiceId,totalKes,status}:{invoiceId:string;totalKes:number;status:string}) {
 if(!["issued","overdue","partially_paid"].includes(status))return null;
 return <div className="mt-3 rounded-lg bg-[#f8f6f1] p-3">
  <p className="text-[10px] font-bold uppercase tracking-wide text-[#8b857a]">Academy invoice payment</p>
  <p className="mt-2 text-xs text-[#77736b]">KSh {Number(totalKes).toLocaleString("en-KE")} · Invoice {invoiceId.slice(0,8)}…</p>
  <XdigitexServiceCheckout orderType="subscription" itemId={invoiceId} amountKes={totalKes} label="institution invoice" successHref="/institution/billing"/>
 </div>;
}
