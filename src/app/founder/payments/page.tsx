import { requireAcademyRole } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { XdigitexProviderControls } from "@/components/founder/XdigitexProviderControls";
import { XdigitexPaylinkReconciliationDesk } from "@/components/founder/XdigitexPaylinkReconciliationDesk";

const labels:Record<string,string>={course:"Course enrolment",membership:"Premium membership",subscription:"Subscription",bundle:"Course bundle",mentorship:"Mentorship",digital_product:"Digital product",bootcamp:"Bootcamp",service:"Academy service"};

export const dynamic="force-dynamic";

export default async function FounderPaymentsPage() {
  await requireAcademyRole(["founder"],"/admin-login");
  const db=createSupabaseAdminClient();
  const [{data:payments,error},{data:settings}]=await Promise.all([
    db.from("payment_transactions").select("id,payer_id,provider,order_type,amount_original,currency,status,provider_receipt,created_at,paid_at,metadata")
      .gte("created_at","2026-12-08T20:32:00.70172Z").order("created_at",{ascending:false}).limit(250),
    db.from("commercial_settings").select("value").eq("setting_key","payment_providers").maybeSingle(),
  ]);
  const payerIds=[...new Set((payments??[]).map(p=>p.payer_id))];
  const {data:profiles}=payerIds.length?await db.from("profiles").select("id,full_name,email").in("id",payerIds):{data:[]};
  const payers=new Map((profiles??[]).map(p=>[p.id,p]));
  const rows=payments??[];
  const successful=rows.filter(p=>p.status==="succeeded");
  const totalKes=successful.filter(p=>p.currency==="KES").reduce((sum,p)=>sum+Number(p.amount_original),0);
  const totalUsd=successful.filter(p=>p.currency==="USD").reduce((sum,p)=>sum+Number(p.amount_original),0);
  const pending=rows.filter(p=>p.status==="pending"||p.status==="initiated").length;
  const failed=rows.filter(p=>p.status==="failed"||p.status==="cancelled").length;
  const providers=(settings?.value as {mpesa?:{enabled?:boolean;environment?:string;production_enabled?:boolean};xdigitex?:{enabled?:boolean;currency?:string;gateways?:string[]}}|null);
  const mpesa=providers?.mpesa;
  const xdigitex=providers?.xdigitex;
  const xdigitexCredentialsReady=Boolean(process.env.XDIGITEX_API_KEY);
  const xdigitexMerchantApproved=process.env.XDIGITEX_KYC_APPROVED==="true";
  const credentialsReady=Boolean(process.env.MPESA_CONSUMER_KEY&&process.env.MPESA_CONSUMER_SECRET&&process.env.MPESA_SHORTCODE&&process.env.MPESA_PASSKEY&&process.env.MPESA_CALLBACK_URL&&process.env.MPESA_CALLBACK_TOKEN);
  return <main className="space-y-6">
    <div><p className="text-[10px] font-extrabold uppercase tracking-[.2em] text-[#9a7940]">Founder · Finance operations</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Payments & reconciliation</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-[#77736b]">One transaction register for Academy checkout destinations. XDigi Pay Link payments are reconciled against merchant transaction history before atomic Academy fulfilment.</p></div>
    {error&&<p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">Transaction records could not be loaded.</p>}
    <section className="grid gap-3 sm:grid-cols-3">
      {[["Successful · recent 250",successful.length],["Awaiting confirmation",pending],["Failed or cancelled",failed]].map(([label,value])=><article key={String(label)} className="rounded-xl border border-[#e8e3d9] bg-white p-5"><p className="text-[10px] font-bold uppercase tracking-wider text-[#8b857a]">{label}</p><p className="mt-3 text-2xl font-bold text-[#25241f]">{Number(value).toLocaleString("en-KE")}</p></article>)}
    </section>
    <XdigitexProviderControls enabled={xdigitex?.enabled===true} gateways={xdigitex?.gateways??[]} credentialsReady={xdigitexCredentialsReady} merchantApproved={xdigitexMerchantApproved}/>
    <XdigitexPaylinkReconciliationDesk />
    <section className="grid gap-3 md:grid-cols-3">
      <article className="rounded-xl border border-[#e8e3d9] bg-white p-5"><p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#9a7940]">Recorded volume · recent 250</p><p className="mt-3 text-2xl font-bold">KSh {totalKes.toLocaleString("en-KE",{maximumFractionDigits:2})}</p><p className="mt-1 text-sm font-semibold text-[#77736b]">$ {totalUsd.toLocaleString("en-US",{maximumFractionDigits:2})} USD</p><p className="mt-2 text-[10px] text-[#898377]">Successful transaction amounts are reported separately by original currency.</p></article>
      <article className="rounded-xl border border-[#e8e3d9] bg-white p-5"><p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#9a7940]">Daraja · legacy transactions</p><div className="mt-3 flex flex-wrap gap-2"><span className="rounded-full bg-[#f8f4e9] px-3 py-1.5 text-[10px] font-bold text-[#8b6b35]">{mpesa?.enabled?"Sandbox/provider enabled":"Provider disabled"}</span><span className="rounded-full bg-[#f8f4e9] px-3 py-1.5 text-[10px] font-bold text-[#8b6b35]">{mpesa?.environment||"Not configured"}</span></div><p className="mt-3 text-xs text-[#77736b]">Credentials: {credentialsReady?"Configured":"Incomplete"} · New Academy STK checkout: Routed through central XDigi Pay Link. Historical callbacks/status remain available.</p></article>
      <article className="rounded-xl border border-[#e8e3d9] bg-white p-5"><p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#9a7940]">Xdigitex · Central Pay Link</p><div className="mt-3 flex flex-wrap gap-2"><span className="rounded-full bg-[#f8f4e9] px-3 py-1.5 text-[10px] font-bold text-[#8b6b35]">{xdigitex?.enabled?"Provider enabled":"Provider disabled"}</span><span className="rounded-full bg-[#f8f4e9] px-3 py-1.5 text-[10px] font-bold text-[#8b6b35]">{xdigitex?.currency||"Currency pending"}</span></div><p className="mt-3 text-xs text-[#77736b]">API credential: {xdigitexCredentialsReady?"Configured":"Not configured"} · Customer-selected methods are configured on the hosted XDigi Pay Link.</p></article>
    </section>
    <section className="overflow-hidden rounded-xl border border-[#e8e3d9] bg-white">
      <div className="border-b border-[#eeeae2] px-5 py-4"><h2 className="text-sm font-bold">Recent transactions</h2><p className="mt-1 text-[10px] text-[#898377]">Latest {rows.length} records · newest first</p></div>
      {!rows.length?<p className="p-6 text-xs text-[#898377]">No payment transactions recorded.</p>:<div className="divide-y divide-[#f0ede7]">{rows.map(p=>{
        const payer=payers.get(p.payer_id);
        const meta=p.metadata as {plan_key?:string;course_title?:string}|null;
        const kind=p.order_type==="membership"?(meta?.plan_key==="premium_annual"?"Premium annual":"Premium monthly"):labels[p.order_type]||p.order_type;
        return <article key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div className="min-w-0"><p className="text-xs font-semibold text-[#292820]">{kind}</p><p className="mt-1 truncate text-[10px] text-[#898377]">{payer?.full_name||payer?.email||p.payer_id}</p><p className="mt-1 text-[10px] text-[#a09a8e]">{new Date(p.created_at).toLocaleString("en-KE")} · {p.provider}{p.provider_receipt?" · "+p.provider_receipt:""}</p></div>
          <div className="text-right"><p className="text-xs font-bold">{p.currency==="USD"?"$":"KSh "}{Number(p.amount_original).toLocaleString(p.currency==="USD"?"en-US":"en-KE")}</p><span className="mt-1 inline-flex rounded-full bg-[#f5f1e8] px-2.5 py-1 text-[9px] font-semibold capitalize text-[#80602c]">{p.status}</span></div>
        </article>;
      })}</div>}
    </section>
  </main>;
}
