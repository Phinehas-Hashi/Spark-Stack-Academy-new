"use client";

import { XdigitexPaylinkCheckout } from "@/components/student/XdigitexPaylinkCheckout";

type ServiceOrder = "assessment" | "certificate" | "certificate_replacement" | "subscription" | "digital_product" | "verification_plus";

export function XdigitexServiceCheckout({orderType,itemId,amountKes,label,successHref,planKey,institutionId}:{
 orderType:ServiceOrder;itemId?:string;amountKes:number;label:string;
 successHref:string;planKey?:"monthly"|"annual";institutionId?:string;
}) {
 return <XdigitexPaylinkCheckout
  endpoint="/api/payments/xdigitex/service-checkout"
  payload={{orderType,...(itemId?{itemId}:{}),...(planKey?{planKey}:{}),...(institutionId?{institutionId}:{})}}
  amountKes={amountKes} label={label} successHref={successHref}
 />;
}
