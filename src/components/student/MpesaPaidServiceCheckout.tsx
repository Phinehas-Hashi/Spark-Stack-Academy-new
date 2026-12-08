"use client";

import { XdigitexServiceCheckout } from "@/components/student/XdigitexServiceCheckout";

export function MpesaPaidServiceCheckout({serviceType,itemId,amountKes,successHref,label}:{
 serviceType:"assessment"|"certificate"|"certificate_replacement";
 itemId:string;amountKes:number;successHref:string;label:string;
}) {
 return <XdigitexServiceCheckout orderType={serviceType} itemId={itemId} amountKes={amountKes} successHref={successHref} label={label}/>;
}
