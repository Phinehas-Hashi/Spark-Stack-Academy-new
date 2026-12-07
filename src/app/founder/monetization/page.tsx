import Link from "next/link";
import { requireAcademyRole } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const money = (value:number) => "KSh " + value.toLocaleString("en-KE",{minimumFractionDigits:2,maximumFractionDigits:2});
const links = [
  {href:"/founder/marketplace",label:"Marketplace & pricing",detail:"Approve revenue streams and govern commercial prices"},
  {href:"/founder/premium-management",label:"Price catalogue",detail:"Set Founder-approved learner and assessment prices"},
  {href:"/founder/platform-settings",label:"Platform controls",detail:"Review commission and payment-provider safety"},
  {href:"/founder/payments",label:"Payments",detail:"Inspect individual transactions and provider receipts"},
  {href:"/founder/revenue",label:"Revenue intelligence",detail:"Review ledger entries and settlement balances"},
  {href:"/founder/marketplace-products",label:"Digital products",detail:"Manage downloadable learning resources"},
  {href:"/founder/digital-product-sales",label:"Digital product sales",detail:"Review verified purchases, free claims and digital entitlements"},
];

export default async function FounderMonetizationPage() {
  await requireAcademyRole(["founder"],"/admin-login");
  const db = createSupabaseAdminClient();
  const [
    {data:streams,error:streamsError},
    {data:prices,error:pricesError},
    {data:payments,error:paymentsError},
    {data:ledger,error:ledgerError},
    {data:payouts,error:payoutsError},
    {data:feeSetting},
  ] = await Promise.all([
    db.from("commercial_revenue_streams").select("stream_key,name,status,enabled,phase").order("phase").order("name"),
    db.from("commercial_price_catalogue").select("price_key,revenue_stream_key,label,amount_kes,currency,status").order("revenue_stream_key").order("label"),
    db.from("payment_transactions").select("id,order_type,revenue_stream_key,amount_kes,amount_original,currency,status,created_at").eq("status","succeeded").order("created_at",{ascending:false}).limit(10000),
    db.from("financial_ledger_entries").select("id,payment_transaction_id,revenue_stream_key,account_code,debit_kes,credit_kes,posted_at").order("posted_at",{ascending:false}).limit(20000),
    db.from("instructor_payout_requests").select("id,status,amount_kes").in("status",["requested","under_review"]).limit(1000),
    db.from("commercial_settings").select("value").eq("setting_key","institution_transaction_fee").maybeSingle(),
  ]);
  const unavailable = streamsError || pricesError || paymentsError || ledgerError || payoutsError;
  const streamRows = streams ?? [];
  const priceRows = prices ?? [];
  const paymentRows = payments ?? [];
  const ledgerRows = ledger ?? [];
  const payoutRows = payouts ?? [];
  const postedIds = new Set(ledgerRows.map(row=>row.payment_transaction_id).filter(Boolean));
  const unposted = paymentRows.filter(row=>!postedIds.has(row.id));
  const grossKes = paymentRows.filter(row=>row.currency==="KES").reduce((sum,row)=>sum+Number(row.amount_kes??0),0);
  const grossUsd = paymentRows.filter(row=>row.currency==="USD").reduce((sum,row)=>sum+Number(row.amount_original??0),0);
  const academyRevenue = ledgerRows.filter(row=>String(row.account_code).startsWith("academy_")).reduce((sum,row)=>sum+Number(row.credit_kes??0),0);
  const instructorPayable = ledgerRows.filter(row=>row.account_code==="instructor_payable").reduce((sum,row)=>sum+Number(row.credit_kes??0),0);
  const institutionPayable = ledgerRows.filter(row=>row.account_code==="institution_payable").reduce((sum,row)=>sum+Number(row.credit_kes??0),0);
  const pendingPayout = payoutRows.reduce((sum,row)=>sum+Number(row.amount_kes??0),0);
  const fee = feeSetting?.value as {enabled?:boolean;rate_percent?:number;proposed_rate_percent?:number}|null;
  const grouped = new Map<string,{count:number;gross:number}>();
  for(const payment of paymentRows) {
    const key = payment.revenue_stream_key || payment.order_type || "unclassified";
    const current = grouped.get(key) ?? {count:0,gross:0};
    current.count += 1;
    current.gross += Number(payment.amount_kes??0);
    grouped.set(key,current);
  }
  const errors = [streamsError,pricesError,paymentsError,ledgerError,payoutsError].filter(Boolean).length;

  return <main className="space-y-6">
    <header className="relative overflow-hidden rounded-2xl bg-[#191a1b] px-6 py-7 text-white sm:px-8 sm:py-9">
      <div className="pointer-events-none absolute -right-14 -top-20 h-64 w-64 rounded-full border border-[#d9bc7b]/15"/>
      <div className="relative">
        <p className="text-[10px] font-extrabold uppercase tracking-[.22em] text-[#dfc17e]">Founder OS · Financial governance</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Monetization overview</h1>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-white/60">A read-only executive view of commercial activation, approved prices, successful payments, ledger allocation and outstanding instructor settlements. Change controls remain in their dedicated Founder modules.</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[10px] font-bold">{streamRows.filter(row=>row.enabled).length} active streams</span>
          <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[10px] font-bold">{priceRows.filter(row=>row.status==="approved").length} approved prices</span>
          <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[10px] font-bold">{paymentRows.length} successful payments sampled</span>
        </div>
      </div>
    </header>

    {unavailable && <section role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-900">Some monetization records could not be loaded. The figures below may be incomplete ({errors} data source(s) unavailable). Verify the commercial and financial migrations before using this view for reconciliation.</section>}

    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {[
        {label:"Successful gross volume · KES",value:money(grossKes),detail:"Original KES amounts from successful payment records"},
        {label:"Successful gross volume · USD",value:"$ "+grossUsd.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2}),detail:"Reported separately; not converted into KES"},
        {label:"Academy-recognised revenue",value:money(academyRevenue),detail:"Credits to Academy revenue accounts in the ledger"},
        {label:"Instructor payable",value:money(instructorPayable),detail:"Recorded instructor liability, separate from Academy revenue"},
        {label:"Institution payable",value:money(institutionPayable),detail:"Institution proceeds remain distinct from Academy revenue"},
        {label:"Instructor payouts awaiting review",value:money(pendingPayout),detail:payoutRows.length+" request(s) · approval is not disbursement"},
      ].map(item=><article key={item.label} className="rounded-xl border border-[#e8e3d9] bg-white p-5"><p className="text-[10px] font-bold uppercase tracking-wider text-[#8b857a]">{item.label}</p><p className="mt-3 text-xl font-bold text-[#25241f]">{item.value}</p><p className="mt-2 text-[10px] leading-5 text-[#898377]">{item.detail}</p></article>)}
    </section>

    <section className="grid gap-3 md:grid-cols-3">
      <article className="rounded-xl border border-[#e8e3d9] bg-white p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-[#8b857a]">Ledger-posted payments</p><p className="mt-2 text-xl font-bold">{postedIds.size.toLocaleString("en-KE")}</p></article>
      <article className="rounded-xl border border-[#e8e3d9] bg-white p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-[#8b857a]">Successful payments without ledger link</p><p className="mt-2 text-xl font-bold">{unposted.length.toLocaleString("en-KE")}</p><p className="mt-1 text-[10px] text-[#898377]">Requires reconciliation review; no automatic backfill is performed here</p></article>
      <article className="rounded-xl border border-[#eadfc8] bg-[#fffaf0] p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-[#8b6b35]">Institution transaction fee</p><p className="mt-2 text-xl font-bold">{Number(fee?.rate_percent??0)}% applied</p><p className="mt-1 text-[10px] text-[#8b806c]">Proposed {Number(fee?.proposed_rate_percent??2)}% remains disabled unless separately approved</p></article>
    </section>

    <details className="group">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl border border-[#e8e3d9] bg-white px-5 py-4 text-sm font-bold text-[#292820] [&::-webkit-details-marker]:hidden">
        <span>Detailed revenue stream breakdown <span className="ml-1 text-xs font-normal text-[#898377]">({streamRows.length} streams)</span></span>
        <span className="text-xs font-semibold text-[#8b6b35] group-open:hidden">Expand</span>
        <span className="hidden text-xs font-semibold text-[#8b6b35] group-open:inline">Collapse</span>
      </summary>
      <div className="mt-3"><section className="overflow-hidden rounded-xl border border-[#e8e3d9] bg-white">
      <div className="border-b border-[#eeeae2] px-5 py-4"><h2 className="text-sm font-bold">Commercial revenue streams</h2><p className="mt-1 text-[10px] text-[#898377]">Activation state and recorded successful volume by stream</p></div>
      {streamRows.length?<div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-xs"><thead className="bg-[#faf9f6] text-[10px] uppercase tracking-wider text-[#8b857a]"><tr><th className="px-5 py-3">Revenue stream</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Payments</th><th className="px-5 py-3 text-right">Gross recorded</th></tr></thead><tbody className="divide-y divide-[#f0ede7]">{streamRows.map(stream=>{const totals=grouped.get(stream.stream_key)??{count:0,gross:0};return <tr key={stream.stream_key}><td className="px-5 py-3"><p className="font-semibold text-[#292820]">{stream.name}</p><p className="mt-1 text-[9px] text-[#9b9488]">{stream.stream_key}</p></td><td className="px-4 py-3"><span className="rounded-full bg-[#f5f1e8] px-2.5 py-1 text-[9px] font-semibold capitalize text-[#80602c]">{stream.status}{stream.enabled?" · enabled":""}</span></td><td className="px-4 py-3 text-right tabular-nums">{totals.count.toLocaleString("en-KE")}</td><td className="px-5 py-3 text-right font-semibold tabular-nums">{money(totals.gross)}</td></tr>})}</tbody></table></div>:<p className="p-5 text-xs text-[#898377]">No commercial revenue streams are configured.</p>}
    </section></div>
    </details>

    <details className="group">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl border border-[#e8e3d9] bg-white px-5 py-4 text-sm font-bold text-[#292820] [&::-webkit-details-marker]:hidden">
        <span>Related finance controls <span className="ml-1 text-xs font-normal text-[#898377]">({links.length} destinations)</span></span>
        <span className="text-xs font-semibold text-[#8b6b35] group-open:hidden">Show links</span>
        <span className="hidden text-xs font-semibold text-[#8b6b35] group-open:inline">Hide links</span>
      </summary>
      <div className="mt-3"><section className="grid gap-3 md:grid-cols-2">
      {links.map(item=><Link key={item.href} href={item.href} className="group rounded-xl border border-[#e9e5dc] bg-white p-4 transition hover:border-[#c9a45c] hover:shadow-sm"><div className="flex items-center justify-between gap-3"><h2 className="text-sm font-semibold text-[#292820]">{item.label}</h2><span className="text-[#b18c4e] transition group-hover:translate-x-1">→</span></div><p className="mt-2 text-xs leading-5 text-[#77736b]">{item.detail}</p></Link>)}
    </section></div>
    </details>
  </main>;
}
