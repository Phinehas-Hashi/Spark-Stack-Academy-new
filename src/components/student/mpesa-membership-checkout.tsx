"use client";

import { XdigitexCheckout } from "@/components/student/XdigitexCheckout";

type PlanKey = "premium_monthly" | "premium_annual";
export function MpesaMembershipCheckout({planKey,amountKes,label}:{planKey:PlanKey;amountKes:number;label:string}) {
 return <XdigitexCheckout orderType="membership" planKey={planKey} amountKes={amountKes} label={label}/>;
}
