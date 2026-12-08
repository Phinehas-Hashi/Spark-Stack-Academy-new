"use client";

import { XdigitexCheckout } from "@/components/student/XdigitexCheckout";

export function MpesaCheckout({courseId,amountKes}:{courseId:string;amountKes:number}) {
 return <XdigitexCheckout orderType="course" courseId={courseId} amountKes={amountKes} label="Course access"/>;
}
