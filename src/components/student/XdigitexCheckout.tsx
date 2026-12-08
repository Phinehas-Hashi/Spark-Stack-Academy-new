"use client";

import { XdigitexPaylinkCheckout } from "@/components/student/XdigitexPaylinkCheckout";

type PlanKey = "premium_monthly" | "premium_annual";
type OrderType = "course" | "membership";

export function XdigitexCheckout({orderType,amountKes,courseId,planKey,label}:{
 orderType:OrderType;amountKes:number;courseId?:string;planKey?:PlanKey;label:string;
}) {
 const payload={orderType,...(courseId?{courseId}:{}),...(planKey?{planKey}:{})};
 return <XdigitexPaylinkCheckout
  key={JSON.stringify(payload)}
  endpoint="/api/payments/xdigitex/checkout"
  payload={payload}
  amountKes={amountKes}
  label={label}
  successHref={orderType==="course"&&courseId?"/student/course-player?courseId="+courseId:"/student"}
 />;
}
