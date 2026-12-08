"use client";

import { XdigitexPaylinkCheckout } from "@/components/student/XdigitexPaylinkCheckout";

type PlanKey = "premium_monthly" | "premium_annual";
type OrderType = "course" | "membership";

export function XdigitexCheckout({orderType,amountKes,courseId,planKey,label}:{
 orderType:OrderType;amountKes:number;courseId?:string;planKey?:PlanKey;label:string;
}) {
 return <XdigitexPaylinkCheckout
  endpoint="/api/payments/xdigitex/checkout"
  payload={{orderType,...(courseId?{courseId}:{}),...(planKey?{planKey}:{})}}
  amountKes={amountKes} label={label}
  successHref={orderType==="course"&&courseId?"/student/course-player?courseId="+courseId:"/student"}
 />;
}
