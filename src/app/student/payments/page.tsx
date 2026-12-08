import { getStudentData } from "@/lib/student/data";
import { StudentPageHeader, EmptyState } from "@/components/student/student-shell";
import Link from "next/link";
import { StudentRefundRequest } from "@/components/student/StudentRefundRequest";
import { MpesaPaymentReconcile } from "@/components/student/MpesaPaymentReconcile";

const planNames: Record<string,string> = {premium_monthly:"Premium monthly membership",premium_annual:"Premium annual membership"};

export default async function PaymentsPage() {
  const {db,profile}=await getStudentData();
  const {data,error}=await db.from("payment_transactions")
    .select("id,course_id,order_type,metadata,amount_original,currency,status,provider_receipt,provider,provider_checkout_id,created_at,paid_at,amount_kes,refunded_amount_kes")
    .eq("payer_id",profile.id).gte("created_at","2026-12-08T20:32:00.70172Z").order("created_at",{ascending:false});
  const {data:paylinkClaims}=await db.from("xdigitex_paylink_claims")
    .select("payment_transaction_id,status").eq("payer_id",profile.id);
  const paylinkClaimMap=new Map((paylinkClaims??[]).map(claim=>[claim.payment_transaction_id,claim.status]));
  const courseIds=[...new Set((data??[]).map(p=>p.course_id).filter((id):id is string=>Boolean(id)))];
  const {data:courses}=courseIds.length?await db.from("courses").select("id,title").in("id",courseIds):{data:[]};
  const courseNames=new Map((courses??[]).map(c=>[c.id,c.title]));
  return <>
    <StudentPageHeader eyebrow="Account finance" title="Payments" description="Review purchases, transaction status and any XDigi payment proof awaiting Founder verification."/>
    <div className="space-y-2">
      {error?<p className="rounded-xl bg-amber-50 p-4 text-xs text-amber-800">Payment history could not be loaded.</p>
      :!data?.length?<EmptyState title="No payments recorded" description="Verified Academy payments will appear here."/>
      :data.map(p=>{
        const meta=p.metadata as {plan_key?:string;digital_product_title?:string}|null;
        const item=p.order_type==="course"?(courseNames.get(p.course_id||"")||"Course enrolment")
          :p.order_type==="membership"?(planNames[meta?.plan_key||""]||"Premium membership")
          :meta?.digital_product_title||p.order_type.replaceAll("_"," ");
        return <article key={p.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#e9e4da] bg-white p-4">
          <div className="min-w-0">
            <p className="text-sm font-semibold">{item}</p>
            <p className="mt-1 text-xs font-bold">{p.currency==="USD"?"$":"KSh "}{Number(p.amount_original).toLocaleString(p.currency==="USD"?"en-US":"en-KE")}</p>
            <p className="mt-1 text-[10px] text-[#969086]">{new Date(p.created_at).toLocaleString("en-KE")}{p.provider_receipt?" · "+p.provider_receipt:""}</p>
            <p className="mt-1 text-[10px] uppercase text-[#969086]">{p.provider}</p>{p.status==="succeeded"&&p.currency==="KES"&&<StudentRefundRequest paymentId={p.id} maxAmount={Math.max(0,Number(p.amount_kes)-Number(p.refunded_amount_kes||0))}/>} {p.status==="pending"&&p.provider==="mpesa"&&p.provider_checkout_id&&<MpesaPaymentReconcile checkoutRequestId={p.provider_checkout_id}/>} {paylinkClaimMap.has(p.id)&&["awaiting_payment","submitted","needs_information","rejected"].includes(paylinkClaimMap.get(p.id)||"")&&<Link href={"/payment-return?paymentId="+p.id} className="mt-2 inline-flex text-[10px] font-bold text-[#8b6a36] underline">{paylinkClaimMap.get(p.id)==="submitted"?"View payment proof status":paylinkClaimMap.get(p.id)==="rejected"?"View rejected payment claim":"Submit / update payment proof"}</Link>}
          </div>
          <div className="flex items-center gap-3"><span className="h-fit rounded-full bg-[#f5f1e8] px-3 py-1.5 text-[10px] font-semibold capitalize text-[#80602c]">{p.status}</span>{p.status==="succeeded"&&<Link href={"/student/receipt?paymentId="+p.id} className="text-[10px] font-bold text-[#8b6a36]">View receipt →</Link>}</div>
        </article>;
      })}
    </div>
    <p className="mt-5 text-[11px] leading-5 text-[#969086]">Payments are marked successful only after provider confirmation is received and validated by the Academy server.</p>
  </>;
}
