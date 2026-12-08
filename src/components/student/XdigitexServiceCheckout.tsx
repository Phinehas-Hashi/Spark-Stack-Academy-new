"use client";

import { XdigitexPaylinkCheckout } from "@/components/student/XdigitexPaylinkCheckout";

type ServiceOrder = "assessment" | "certificate" | "certificate_replacement" | "subscription" | "digital_product" | "verification_plus";

export function XdigitexServiceCheckout({orderType,itemId,amountKes,label,successHref,planKey,institutionId}:{
 orderType:ServiceOrder;itemId?:string;amountKes:number;label:string;
 successHref:string;planKey?:"monthly"|"annual";institutionId?:string;
}) {
 const payload={orderType,...(itemId?{itemId}:{}),...(planKey?{planKey}:{}),...(institutionId?{institutionId}:{})};
 return <XdigitexPaylinkCheckout
  key={JSON.stringify(payload)}
  endpoint="/api/payments/xdigitex/service-checkout"
  payload={payload}
  amountKes={amountKes}
  label={label}
  successHref={successHref}
 />;
}
