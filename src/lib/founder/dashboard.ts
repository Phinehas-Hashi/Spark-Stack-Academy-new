import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
type CountResult={count:number|null;error:{message:string}|null};
export type FounderDashboardData={students:number;instructors:number;admins:number;activeCourses:number;institutions:number;pendingInstitutions:number;openTickets:number;totalRevenue:number;recentRevenue:number;activity:{id:string;action:string;resource_type:string;resource_id:string|null;created_at:string}[];revenueByDay:{date:string;label:string;amount:number}[];connected:boolean;warnings:string[]};
const empty=():FounderDashboardData=>({students:0,instructors:0,admins:0,activeCourses:0,institutions:0,pendingInstitutions:0,openTickets:0,totalRevenue:0,recentRevenue:0,activity:[],revenueByDay:[],connected:false,warnings:[]});
export async function getFounderDashboardData():Promise<FounderDashboardData>{const out=empty();try{const db=createSupabaseAdminClient();const since=new Date(Date.now()-7*86400000).toISOString();const results=await Promise.all([
db.from("profiles").select("id",{count:"exact",head:true}).eq("role","student").eq("account_status","active"),
db.from("profiles").select("id",{count:"exact",head:true}).eq("role","instructor").eq("account_status","active"),
db.from("profiles").select("id",{count:"exact",head:true}).eq("role","admin").eq("account_status","active"),
db.from("courses").select("id",{count:"exact",head:true}).eq("status","published"),
db.from("institutions").select("id",{count:"exact",head:true}),
db.from("institutions").select("id",{count:"exact",head:true}).in("application_status",["pending","under_review"]),
db.from("support_tickets").select("id",{count:"exact",head:true}).in("status",["open","in_progress","waiting"]),
db.from("payment_transactions").select("amount_kes,created_at").eq("status","succeeded").order("created_at",{ascending:false}).limit(5000),
db.from("audit_logs").select("id,action,resource_type,resource_id,created_at").order("created_at",{ascending:false}).limit(8)
]);const labels=["students","instructors","admins","activeCourses","institutions","pendingInstitutions","openTickets"];for(let i=0;i<labels.length;i++){const result=results[i] as CountResult;if(result.error)out.warnings.push(labels[i]);(out as unknown as Record<string,unknown>)[labels[i]]=result.count??0}
const payments=results[7] as {data:{amount_kes:number|string;created_at:string}[]|null;error:{message:string}|null};if(payments.error)out.warnings.push("payments");else{const rows=payments.data??[];out.totalRevenue=rows.reduce((sum,row)=>sum+Number(row.amount_kes||0),0);out.recentRevenue=rows.filter(row=>row.created_at>=since).reduce((sum,row)=>sum+Number(row.amount_kes||0),0);const daily=new Map<string,number>();for(const row of rows){const date=new Date(row.created_at).toISOString().slice(0,10);daily.set(date,(daily.get(date)??0)+Number(row.amount_kes||0))}out.revenueByDay=Array.from({length:7},(_,index)=>{const day=new Date();day.setUTCDate(day.getUTCDate()-(6-index));const date=day.toISOString().slice(0,10);return {date,label:day.toLocaleDateString("en",{weekday:"short",timeZone:"UTC"}),amount:daily.get(date)??0}})}
const logs=results[8] as {data:FounderDashboardData["activity"]|null;error:{message:string}|null};if(logs.error)out.warnings.push("activity");else out.activity=logs.data??[];out.connected=true;return out}catch{return out}}
