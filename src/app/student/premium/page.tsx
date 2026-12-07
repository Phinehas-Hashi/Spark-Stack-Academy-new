import { getStudentData } from "@/lib/student/data";
import { StudentPageHeader, StudentPanel } from "@/components/student/student-shell";
import { XdigitexCheckout } from "@/components/student/XdigitexCheckout";

const planLabels: Record<string, string> = {
  premium_monthly: "Monthly membership",
  premium_annual: "Annual membership",
};

export default async function PremiumPage() {
  const { db, profile } = await getStudentData();
  const [{ data: plans }, { data: membership }] = await Promise.all([
    db.from("platform_pricing").select("pricing_key,amount_kes,currency")
      .in("pricing_key", ["premium_monthly", "premium_annual"]).order("pricing_key"),
    db.from("student_memberships").select("plan_key,status,starts_at,ends_at")
      .eq("student_id", profile.id).maybeSingle(),
  ]);
  const active = membership?.status === "active" && new Date(membership.ends_at).getTime() > Date.now();

  return <>
    <StudentPageHeader eyebrow="Academy membership" title="Premium access"
      description="Choose a membership plan. Pricing is controlled centrally by Academy management."/>
    {active && <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
      <p className="text-sm font-bold text-emerald-900">Premium membership active</p>
      <p className="mt-1 text-xs text-emerald-800">{planLabels[membership.plan_key] || "Premium plan"} · Expires {new Date(membership.ends_at).toLocaleDateString("en-KE")}</p>
    </div>}
    <div className="grid gap-4 sm:grid-cols-2">
      {(plans ?? []).map(plan => <StudentPanel key={plan.pricing_key} title={planLabels[plan.pricing_key] || plan.pricing_key}>
        <p className="text-2xl font-semibold">{plan.currency === "USD" ? "$" : "KSh "}{Number(plan.amount_kes).toLocaleString(plan.currency === "USD" ? "en-US" : "en-KE")}</p>
        <p className="mt-2 text-xs text-[#77736b]">Price set by Academy management.</p>
        {plan.currency === "KES"
          ? <XdigitexCheckout orderType="membership" planKey={plan.pricing_key as "premium_monthly" | "premium_annual"} amountKes={Number(plan.amount_kes)} label={planLabels[plan.pricing_key] || "Premium"} />
          : <p className="mt-4 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">International checkout is not enabled for this plan yet.</p>}
      </StudentPanel>)}
    </div>
    {!plans?.length && <p className="text-xs text-[#77736b]">Premium plans have not yet been published by Academy management.</p>}
    <p className="mt-5 text-[11px] leading-5 text-[#969086]">Membership access is granted only after the Academy receives and verifies the payment provider confirmation. Monthly and annual plans are one-time payments for the selected term; automatic recurring renewal is not enabled.</p>
  </>;
}
