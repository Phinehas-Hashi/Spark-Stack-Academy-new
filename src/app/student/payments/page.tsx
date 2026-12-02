import { getStudentData } from "@/lib/student/data";
import { StudentPageHeader, EmptyState } from "@/components/student/student-shell";

export default async function PaymentsPage() {
  const {db,profile}=await getStudentData();
  const {data,error}=await db.from("payment_transactions")
    .select("id,amount_original,currency,status,provider_receipt,provider,created_at,paid_at")
    .eq("payer_id",profile.id).order("created_at",{ascending:false});
  return <>
    <StudentPageHeader eyebrow="Account finance" title="Payments" description="Review your course payment transactions and confirmation status."/>
    <div className="space-y-2">
      {error?<p className="rounded-xl bg-amber-50 p-4 text-xs text-amber-800">Payment history could not be loaded.</p>
      :!data?.length?<EmptyState title="No payments recorded" description="Verified paid-course transactions will be listed here."/>
      :data.map(p=><article key={p.id} className="flex justify-between gap-4 rounded-xl border border-[#e9e4da] bg-white p-4">
        <div>
          <p className="text-sm font-semibold">{p.currency==="USD"?"$":"KSh "}{Number(p.amount_original).toLocaleString(p.currency==="USD"?"en-US":"en-KE")}</p>
          <p className="mt-1 text-[10px] text-[#969086]">{new Date(p.created_at).toLocaleString("en-KE")}{p.provider_receipt?" · "+p.provider_receipt:""}</p>
          <p className="mt-1 text-[10px] uppercase text-[#969086]">{p.provider}</p>
        </div>
        <span className="h-fit rounded-full bg-[#f5f1e8] px-3 py-1.5 text-[10px] font-semibold capitalize text-[#80602c]">{p.status}</span>
      </article>)}
    </div>
    <p className="mt-5 text-[11px] leading-5 text-[#969086]">Payments are marked successful only after provider confirmation is received and validated by the Academy server.</p>
  </>;
}
