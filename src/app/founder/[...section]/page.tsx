import InstitutionFeeManager from "@/components/founder/InstitutionFeeManager";
import { InstitutionMerchantAccountManager } from "@/components/founder/InstitutionMerchantAccountManager";
import { FounderOperations } from "@/components/founder/FounderOperations";
import { FounderPlatformControls } from "@/components/founder/FounderPlatformControls";
import { FounderAnalytics } from "@/components/founder/FounderAnalytics";
import { FounderProfileSettings } from "@/components/founder/FounderProfileSettings";
import { InstitutionInvoiceManager } from "@/components/founder/InstitutionInvoiceManager";
import { FounderIntelligence } from "@/components/founder/FounderIntelligence";
import { FounderInvitationList } from "@/components/founder/FounderInvitationList";
import { FounderAdminInviteForm } from "@/components/founder/FounderAdminInviteForm";
import { FounderControlTower } from "@/components/founder/FounderControlTower";
import { FounderIncidentCentre } from "@/components/founder/FounderIncidentCentre";
import { requireAcademyRole } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import Link from "next/link";

export const dynamic="force-dynamic";
const pages:Record<string,{title:string;description:string;group:string}>={
 "command-center":{title:"Platform Command Center",description:"Monitor platform activity and operational priorities.",group:"Command"},
 "control-tower":{title:"Control Tower",description:"Schedule portal and service maintenance, coordinate notifications and review operational windows.",group:"Command"},
 "messages":{title:"Founder Messages",description:"Review platform communications and executive correspondence.",group:"Command"},
 "reports":{title:"Critical Reports",description:"Triage support cases and unresolved operational issues.",group:"Command"},
 "spark-ai":{title:"Spark AI",description:"Founder intelligence and assisted platform analysis.",group:"Intelligence"},
 "analytics":{title:"Platform Analytics",description:"Monitor learner growth, course performance and institutional activity.",group:"Intelligence"},
 "revenue":{title:"Revenue",description:"Review successful transactions and financial summaries.",group:"Intelligence"},
 "payments":{title:"Payments",description:"Review payment records and transaction reconciliation.",group:"Operations"},
 "students":{title:"Student Management",description:"Review student accounts, access and enrolment activity.",group:"Operations"},
 "courses":{title:"Course Management",description:"Review catalogue quality and course publication status.",group:"Operations"},
 "instructors":{title:"Instructor Management",description:"Review instructor profiles and teaching access.",group:"Operations"},
 "instructor-admissions":{title:"Instructor Admissions",description:"Review instructor applications and admission decisions.",group:"Operations"},
 "institutions":{title:"Institution Management",description:"Review institutional applications and onboarding status.",group:"Operations"},
 "announcements":{title:"Announcements",description:"Publish platform-wide and role-targeted announcements.",group:"Operations"},
 "notifications":{title:"Notifications",description:"Review notification activity.",group:"Operations"},
 "monetization":{title:"Monetization",description:"Manage Academy monetization configuration and financial rules.",group:"Platform"},
 "marketplace":{title:"Marketplace & Pricing",description:"Configure marketplace presentation and commercial rules.",group:"Platform"},
 "marketplace-products":{title:"Product Management",description:"Manage marketplace products and catalogue records.",group:"Platform"},
 "premium-management":{title:"Premium Management",description:"Manage Premium plans and founder-controlled pricing.",group:"Platform"},
 "platform-settings":{title:"Platform Control",description:"Manage approved global Academy settings and service configuration.",group:"Platform"},
 "academy-profile":{title:"Academy Setup",description:"Manage the Academy public profile and institutional identity.",group:"Platform"},
 "security":{title:"Security & Maintenance",description:"Review account security, access controls and audit activity.",group:"Platform"},
 "system-health":{title:"System Health",description:"Inspect connected service signals and payment configuration readiness.",group:"Platform"},
 "settings":{title:"Founder Settings",description:"Manage founder profile and workspace preferences.",group:"Platform"},
 "admin-management":{title:"Admin Management",description:"Manage trusted Academy administrator access.",group:"Platform"},
 "institution-billing":{title:"Institution Billing & Fees",description:"Set onboarding, recurring platform and optional service charges.",group:"Platform"}
};
export default async function FounderSectionPage({params}:{params:Promise<{section:string[]}>}){
 const {profile}=await requireAcademyRole(["founder"],"/admin-login");
 const {section}=await params;const key=section.join("/");
 const page=pages[key]??(key==="wallets/wallets"?{title:"Wallets & Payouts",description:"Review instructor earnings and payout requests.",group:"Operations"}:null);
 if(!page)return <main className="rounded-2xl border border-[#e9e5dc] bg-white p-8"><p className="text-[10px] font-extrabold uppercase tracking-[.2em] text-[#987638]">Founder workspace</p><h1 className="mt-3 text-2xl font-semibold">Page not found</h1><Link href="/founder" className="mt-5 inline-flex text-sm font-bold text-[#987638]">Return to command centre →</Link></main>;
 const db=createSupabaseAdminClient();
 if(key==="spark-ai"||key==="command-center"||key==="system-health"){
  const [students,instructors,admins,courses,institutions,tickets,payouts,payments,provider]=await Promise.all([
   db.from("profiles").select("id",{count:"exact",head:true}).eq("role","student").eq("account_status","active"),
   db.from("profiles").select("id",{count:"exact",head:true}).eq("role","instructor").eq("account_status","active"),
   db.from("profiles").select("id",{count:"exact",head:true}).eq("role","admin").eq("account_status","active"),
   db.from("courses").select("id,title,status").in("status",["submitted","under_review","published","draft","rejected"]).order("created_at",{ascending:false}).limit(1000),
   db.from("institutions").select("id,name,application_status").in("application_status",["pending","under_review","approved","rejected"]).order("created_at",{ascending:false}).limit(500),
   db.from("support_tickets").select("id,subject,priority,status").in("status",["open","in_progress","waiting"]).order("created_at",{ascending:false}).limit(500),
   db.from("instructor_payout_requests").select("id,status,amount_kes").in("status",["requested","under_review"]).limit(500),
   db.from("payment_transactions").select("id,status,created_at").order("created_at",{ascending:false}).limit(1000),
   db.from("commercial_settings").select("value").eq("setting_key","payment_providers").maybeSingle()
  ]);
  const courseRows=courses.data??[];const institutionRows=institutions.data??[];const ticketRows=tickets.data??[];const payoutRows=payouts.data??[];const paymentRows=payments.data??[];
  const submitted=courseRows.filter(x=>["submitted","under_review"].includes(x.status));
  const pendingInstitutions=institutionRows.filter(x=>["pending","under_review"].includes(x.application_status));
  const urgentTickets=ticketRows.filter(x=>x.priority==="urgent");
  const pendingPayouts=payoutRows.reduce((sum,x)=>sum+Number(x.amount_kes||0),0);
  const providerConfig=provider.data?.value as {mpesa?:{enabled?:boolean;environment?:string;production_enabled?:boolean}}|null;
  const mpesa=providerConfig?.mpesa;
  const signals=[];
  if(submitted.length)signals.push({level:"attention" as const,title:"Course moderation queue",detail:submitted.length+" course(s) are awaiting review. Check curriculum completeness and quality before marketplace publication.",action:"Review courses",href:"/founder/courses"});
  if(pendingInstitutions.length)signals.push({level:"attention" as const,title:"Institution applications pending",detail:pendingInstitutions.length+" institution application(s) need a decision. Approval starts the configured 14-day trial.",action:"Review institutions",href:"/founder/institutions"});
  if(urgentTickets.length)signals.push({level:"attention" as const,title:"Urgent support cases",detail:urgentTickets.length+" urgent support case(s) remain open or in progress.",action:"Open reports",href:"/founder/reports"});
  if(payoutRows.length)signals.push({level:"watch" as const,title:"Instructor payout requests",detail:payoutRows.length+" payout request(s) worth KSh "+pendingPayouts.toLocaleString("en-KE")+" are awaiting review. Approval is not a disbursement.",action:"Review payouts",href:"/founder/wallets/wallets"});
  if(!admins.count)signals.push({level:"attention" as const,title:"No administrator accounts",detail:"There are currently no active administrator profiles. Establish Founder access first, then invite trusted administrators through the single-use invitation workflow.",action:"Admin governance",href:"/founder/admin-management"});
  if(!submitted.length&&!pendingInstitutions.length&&!urgentTickets.length&&!payoutRows.length)signals.push({level:"positive" as const,title:"No critical operational queue detected",detail:"The current records contain no submitted courses, pending institution decisions, urgent tickets or payout requests."});
  const metrics=[{label:"Active students",value:students.count??0},{label:"Active instructors",value:instructors.count??0},{label:"Active administrators",value:admins.count??0},{label:"Published courses",value:courseRows.filter(x=>x.status==="published").length},{label:"Pending decisions",value:submitted.length+pendingInstitutions.length+urgentTickets.length+payoutRows.length}];
  if(key==="system-health"){
   const dbOk=!courses.error&&!students.error&&!provider.error;
   const firebaseConfigured=Boolean(process.env.FIREBASE_ADMIN_PROJECT_ID&&process.env.FIREBASE_ADMIN_CLIENT_EMAIL&&process.env.FIREBASE_ADMIN_PRIVATE_KEY);
   const mpesaConfigured=Boolean(mpesa?.enabled);
   const health=[
    {level:dbOk?"positive" as const:"attention" as const,title:"Supabase database",detail:dbOk?"Server-side query completed successfully.":"One or more diagnostic database queries failed.",action:"",href:""},
    {level:firebaseConfigured?"positive" as const:"attention" as const,title:"Firebase project configuration",detail:firebaseConfigured?"A Firebase project identifier is present in the server environment. This checks configuration presence, not a live token exchange.":"No Firebase project identifier was detected in the server environment.",action:"",href:""},
    {level:mpesaConfigured?"watch" as const:"attention" as const,title:"M-Pesa provider",detail:mpesaConfigured?"Provider is marked enabled in commercial settings. Verify credentials and perform a sandbox checkout before enabling production settlement.":"M-Pesa is not marked enabled in provider settings. Checkout should remain unavailable until configured.",action:"Payment controls",href:"/founder/platform-settings"},
    {level:mpesa?.production_enabled?"attention" as const:"positive" as const,title:"Production payment switch",detail:mpesa?.production_enabled?"Production checkout is marked enabled. Confirm live Daraja credentials, callback verification and reconciliation before accepting real payments.":"Production checkout remains locked; keep it locked until live provider verification and reconciliation tests are complete.",action:"Payment controls",href:"/founder/platform-settings"},
    {level:"positive" as const,title:"Invitation security",detail:"Administrator invitations are stored as SHA-256 token hashes, email-bound, single-use and time-limited.",action:"Admin governance",href:"/founder/admin-management"}
   ];
   return <FounderIntelligence section="system-health" metrics={[{label:"Database check",value:dbOk?"Passed":"Needs review"},{label:"Firebase config",value:firebaseConfigured?"Present":"Missing"},{label:"M-Pesa",value:mpesaConfigured?"Enabled":"Not enabled"},{label:"Recent payment records",value:paymentRows.length}]} insights={health} generatedAt={new Date().toISOString()}/>;
  }
  if(key==="spark-ai"){
   const insightList=[
    {level:"positive" as const,title:"Learner and teaching capacity",detail:(students.count??0)+" active students and "+(instructors.count??0)+" active instructors are currently recorded."},
    {level:submitted.length?"attention" as const:"positive" as const,title:"Catalogue readiness",detail:submitted.length?submitted.length+" courses require moderation before publication. Review curriculum and lesson completeness.":"No submitted courses are waiting for moderation.",action:"Course governance",href:"/founder/courses"},
    {level:pendingInstitutions.length?"attention" as const:"positive" as const,title:"Institution onboarding",detail:pendingInstitutions.length?pendingInstitutions.length+" institution applications are awaiting decisions.":"No institution applications are awaiting a decision.",action:"Institution management",href:"/founder/institutions"},
    {level:urgentTickets.length?"attention" as const:"positive" as const,title:"Learner experience risk",detail:urgentTickets.length?urgentTickets.length+" urgent support cases need attention.":"No urgent open support cases were found.",action:"Support desk",href:"/founder/reports"},
    {level:payoutRows.length?"watch" as const:"positive" as const,title:"Instructor settlement queue",detail:payoutRows.length?payoutRows.length+" payout requests representing KSh "+pendingPayouts.toLocaleString("en-KE")+" are awaiting review.":"No instructor payout requests are awaiting review.",action:"Payout oversight",href:"/founder/wallets/wallets"},
    {level:paymentRows.length?"watch" as const:"positive" as const,title:"Payment record coverage",detail:paymentRows.length+" recent payment records were sampled. Use reconciliation controls to investigate pending, failed or unmatched provider callbacks.",action:"Payment oversight",href:"/founder/payments"}
   ];
   return <FounderIntelligence section="spark-ai" metrics={metrics} insights={insightList} generatedAt={new Date().toISOString()}/>;
  }
  return <FounderIntelligence section="command-center" metrics={[...metrics,{label:"Urgent cases",value:urgentTickets.length},{label:"Payout value awaiting review",value:"KSh "+pendingPayouts.toLocaleString("en-KE")}]} insights={signals} generatedAt={new Date().toISOString()}/>;
 }
 if(key==="spark-ai"){
  const enabled=process.env.SPARK_AI_ENABLED==="true" && Boolean((await import("@/lib/spark-ai/server")).getSparkAIGatewayToken());
  const {FounderSparkAIWorkspace}=await import("@/components/founder/FounderSparkAIWorkspace");
  return <FounderSparkAIWorkspace enabled={enabled}/>;
 }
 if(key==="control-tower"){
  const [{data:events,error:eventsError},{data:jobs,error:jobsError}]=await Promise.all([
   db.from("maintenance_windows").select("*").order("created_at",{ascending:false}).limit(100),
   db.from("maintenance_notification_jobs").select("id,maintenance_id,event_key,scheduled_for,status").order("scheduled_for",{ascending:false}).limit(500)
  ]);
  if(eventsError||jobsError)return <main className="rounded-2xl border border-[#e9e5dc] bg-white p-8"><h1 className="text-xl font-semibold">Control Tower unavailable</h1><p className="mt-2 text-sm text-[#77736b]">The maintenance records could not be loaded. Check the database migration and try again.</p></main>;
  const grouped=new Map<string,typeof jobs>();
  for(const job of jobs??[]){const list=grouped.get(job.maintenance_id)??[];list.push(job);grouped.set(job.maintenance_id,list);}
  const initialEvents=(events??[]).map(event=>({...event,jobs:grouped.get(event.id)??[]}));
  return <div className="space-y-8"><FounderControlTower initialEvents={initialEvents}/><FounderIncidentCentre initialIncidents={[]} maintenance={initialEvents.map(event=>({id:event.id,title:event.title,status:event.status,starts_at:event.starts_at,ends_at:event.ends_at,scope:event.scope,mode:event.mode}))}/></div>;
 }
 if(key==="settings")return <FounderProfileSettings fullName={profile.full_name||"Founder"} email={profile.email}/>;
 if(key==="platform-settings"||key==="monetization"){
  const [{data:commission},{data:providers}]=await Promise.all([
   db.from("commercial_settings").select("value").eq("setting_key","marketplace_commission").maybeSingle(),
   db.from("commercial_settings").select("value").eq("setting_key","payment_providers").maybeSingle()
  ]);
  const split=commission?.value as {rate?:number}|null;
  const payment=providers?.value as {mpesa?:{enabled?:boolean;environment?:string;production_enabled?:boolean}}|null;
  return <FounderPlatformControls commissionRate={Number(split?.rate??0.25)} mpesaEnabled={Boolean(payment?.mpesa?.enabled)} mpesaEnvironment={payment?.mpesa?.environment??"sandbox"} productionEnabled={Boolean(payment?.mpesa?.production_enabled)}/>;
 }
 if(key==="security"){
  const {data}=await db.from("audit_logs").select("id,actor_profile_id,action,resource_type,resource_id,metadata,created_at").order("created_at",{ascending:false}).limit(250);
  const ids=[...new Set((data??[]).map(x=>x.actor_profile_id).filter(Boolean))] as string[];
  const {data:people}=ids.length?await db.from("profiles").select("id,full_name,email").in("id",ids):{data:[]};
  const names=new Map((people??[]).map(x=>[x.id,x.full_name||x.email]));
  const rows=(data??[]).map(x=>({id:x.id,actor_name:names.get(x.actor_profile_id)||"System",action:x.action,resource_type:x.resource_type,resource_id:x.resource_id,metadata_summary:JSON.stringify(x.metadata??{}),created_at:x.created_at}));
  return <FounderOperations section="security" rows={rows} metrics={[{label:"Audit events loaded",value:rows.length},{label:"Founder actions",value:rows.filter(x=>String(x.action).startsWith("founder_")).length}]}/>;
 }
 if(key==="messages"){
  const {data}=await db.from("messages").select("id,conversation_id,sender_id,body,sent_at,deleted_at").order("sent_at",{ascending:false}).limit(200);
  const ids=[...new Set((data??[]).map(x=>x.sender_id))];
  const {data:people}=ids.length?await db.from("profiles").select("id,full_name,email").in("id",ids):{data:[]};
  const names=new Map((people??[]).map(x=>[x.id,x.full_name||x.email]));
  const rows=(data??[]).map(x=>({...x,sender_name:names.get(x.sender_id)||"Academy user"}));
  return <FounderOperations section="messages" rows={rows} metrics={[{label:"Recent messages",value:rows.length}]}/>;
 }
 if(key==="notifications"){
  const {data}=await db.from("notifications").select("id,recipient_id,notification_type,title,body,read_at,created_at").order("created_at",{ascending:false}).limit(200);
  const ids=[...new Set((data??[]).map(x=>x.recipient_id))];
  const {data:people}=ids.length?await db.from("profiles").select("id,full_name,email").in("id",ids):{data:[]};
  const names=new Map((people??[]).map(x=>[x.id,x.full_name||x.email]));
  const rows=(data??[]).map(x=>({...x,recipient_name:names.get(x.recipient_id)||"Academy user"}));
  return <FounderOperations section="notifications" rows={rows} metrics={[{label:"Notifications",value:rows.length},{label:"Unread",value:rows.filter(x=>!x.read_at).length}]}/>;
 }
 if(key==="institution-billing")return <main className="space-y-6"><Link href="/founder" className="text-[11px] font-bold text-[#987638]">← Founder command centre</Link><section className="rounded-2xl border border-[#e9e5dc] bg-white p-7 sm:p-9"><p className="text-[10px] font-extrabold uppercase tracking-[.2em] text-[#987638]">Platform monetization · Founder only</p><h1 className="mt-3 text-3xl font-semibold">Institution Billing & Fees</h1><p className="mt-4 max-w-2xl text-sm leading-7 text-[#77736b]">Configure one-time onboarding, monthly or annual platform access, and optional services. Amounts are founder-controlled and not hardcoded in institution accounts.</p></section><InstitutionInvoiceManager/><InstitutionFeeManager/><InstitutionMerchantAccountManager/></main>;
 if(key==="students"||key==="instructors"||key==="admin-management"){
  const role=key==="students"?"student":key==="instructors"?"instructor":"admin";
  const {data}=await db.from("profiles").select("id,full_name,email,role,account_status,instructor_expertise,country,region,created_at").eq("role",role).order("created_at",{ascending:false}).limit(500);
  return key==="admin-management"?<div className="space-y-6"><FounderAdminInviteForm/><FounderInvitationList/><FounderOperations section={key} rows={data??[]} metrics={[{label:"Accounts in view",value:data?.length??0},{label:"Active",value:(data??[]).filter(x=>x.account_status==="active").length},{label:"Suspended",value:(data??[]).filter(x=>x.account_status==="suspended").length}]}/></div>:<FounderOperations section={key} rows={data??[]} metrics={[{label:"Accounts in view",value:data?.length??0},{label:"Active",value:(data??[]).filter(x=>x.account_status==="active").length},{label:"Suspended",value:(data??[]).filter(x=>x.account_status==="suspended").length}]}/>;
 }
 if(key==="institutions"){
  const {data}=await db.from("institutions").select("id,name,legal_name,registration_number,application_status,created_by,trial_started_at,trial_ends_at,created_at,billing_status,billing_cycle").order("created_at",{ascending:false}).limit(300);
  return <FounderOperations section={key} rows={data??[]} metrics={[{label:"Applications",value:data?.length??0},{label:"Pending review",value:(data??[]).filter(x=>["pending","under_review"].includes(x.application_status)).length},{label:"Approved",value:(data??[]).filter(x=>x.application_status==="approved").length}]}/>;
 }
 if(key==="courses"){
  const {data}=await db.from("courses").select("id,title,instructor_id,level,price_kes,status,published_at,created_at").order("created_at",{ascending:false}).limit(300);
  const ids=[...new Set((data??[]).map(x=>x.instructor_id))];
  const {data:people}=ids.length?await db.from("profiles").select("id,full_name,email").in("id",ids):{data:[]};
  const names=new Map((people??[]).map(x=>[x.id,x.full_name||x.email]));
  const rows=(data??[]).map(x=>({...x,instructor_name:names.get(x.instructor_id)||"Instructor"}));
  return <FounderOperations section={key} rows={rows} metrics={[{label:"Total courses",value:rows.length},{label:"Published",value:rows.filter(x=>x.status==="published").length},{label:"Under review",value:rows.filter(x=>x.status==="under_review"||x.status==="submitted").length},{label:"Drafts",value:rows.filter(x=>x.status==="draft").length}]}/>;
 }
 if(key==="reports"){
  const {data}=await db.from("support_tickets").select("id,requester_id,subject,priority,status,created_at,updated_at").order("created_at",{ascending:false}).limit(300);
  const ids=[...new Set((data??[]).map(x=>x.requester_id))];
  const {data:people}=ids.length?await db.from("profiles").select("id,full_name,email").in("id",ids):{data:[]};
  const names=new Map((people??[]).map(x=>[x.id,x.full_name||x.email]));
  const rows=(data??[]).map(x=>({...x,requester_name:names.get(x.requester_id)||"Academy user"}));
  return <FounderOperations section={key} rows={rows} metrics={[{label:"Total cases",value:rows.length},{label:"Open",value:rows.filter(x=>x.status==="open").length},{label:"Urgent",value:rows.filter(x=>x.priority==="urgent"&&x.status!=="resolved"&&x.status!=="closed").length},{label:"Resolved",value:rows.filter(x=>x.status==="resolved").length}]}/>;
 }
 if(key==="announcements"){
  const {data}=await db.from("announcements").select("id,title,audience,published_at,expires_at,created_at").is("institution_id",null).order("created_at",{ascending:false}).limit(200);
  return <FounderOperations section={key} rows={data??[]} metrics={[{label:"Published notices",value:data?.length??0},{label:"Active",value:(data??[]).filter(x=>!x.expires_at||new Date(x.expires_at)>new Date()).length}]}/>;
 }
 if(key==="analytics"){
  const [students,instructors,enrollments,institutions,pendingInstitutions,courses,payments]=await Promise.all([
   db.from("profiles").select("id",{count:"exact",head:true}).eq("role","student").eq("account_status","active"),
   db.from("profiles").select("id",{count:"exact",head:true}).eq("role","instructor").eq("account_status","active"),
   db.from("enrollments").select("id,status,course_id").limit(10000),
   db.from("institutions").select("id",{count:"exact",head:true}),
   db.from("institutions").select("id",{count:"exact",head:true}).in("application_status",["pending","under_review"]),
   db.from("courses").select("id,title,status").order("created_at",{ascending:false}).limit(1000),
   db.from("payment_transactions").select("amount_original,currency,status,created_at").eq("status","succeeded").order("created_at",{ascending:false}).limit(10000)
  ]);
  const enrolled=enrollments.data??[];const courseRows=courses.data??[];const paymentRows=payments.data??[];
  const revenueKes=paymentRows.filter(x=>x.currency==="KES").reduce((sum,x)=>sum+Number(x.amount_original||0),0);
  const revenueUsd=paymentRows.filter(x=>x.currency==="USD").reduce((sum,x)=>sum+Number(x.amount_original||0),0);
  const since=new Date();since.setUTCDate(since.getUTCDate()-13);
  const daily=new Map<string,number>();for(const x of paymentRows){const date=new Date(x.created_at).toISOString().slice(0,10);if(new Date(date+"T00:00:00Z")>=since)daily.set(date,(daily.get(date)??0)+Number(x.amount_original||0))}
  const revenue=Array.from({length:14},(_,i)=>{const d=new Date();d.setUTCDate(d.getUTCDate()-(13-i));const date=d.toISOString().slice(0,10);return {date,label:d.toLocaleDateString("en",{day:"numeric",month:"short",timeZone:"UTC"}),amount:daily.get(date)??0}});
  const counts=new Map<string,number>();for(const e of enrolled)counts.set(e.course_id,(counts.get(e.course_id)??0)+1);
  const topCourses=courseRows.map(x=>({id:x.id,title:x.title,status:x.status,enrollments:counts.get(x.id)??0})).sort((a,b)=>b.enrollments-a.enrollments).slice(0,8);
  return <FounderAnalytics students={students.count??0} instructors={instructors.count??0} activeEnrollments={enrolled.filter(x=>x.status==="active").length} completedEnrollments={enrolled.filter(x=>x.status==="completed").length} institutions={institutions.count??0} pendingInstitutions={pendingInstitutions.count??0} publishedCourses={courseRows.filter(x=>x.status==="published").length} draftCourses={courseRows.filter(x=>x.status==="draft").length} revenueKes={revenueKes} revenueUsd={revenueUsd} revenue={revenue} topCourses={topCourses}/>;
 }
 if(key==="revenue"){
  const [{data:payments,error:paymentsError},{data:ledger,error:ledgerError},{data:streams,error:streamsError},{data:feeSetting}]=await Promise.all([
   db.from("payment_transactions").select("id,order_type,revenue_stream_key,amount_kes,currency,status,created_at").eq("status","succeeded").order("created_at",{ascending:false}).limit(10000),
   db.from("financial_ledger_entries").select("id,payment_transaction_id,revenue_stream_key,account_code,debit_kes,credit_kes,posted_at").order("posted_at",{ascending:false}).limit(20000),
   db.from("commercial_revenue_streams").select("stream_key,name,status,enabled,phase").order("phase").order("name"),
   db.from("commercial_settings").select("value").eq("setting_key","institution_transaction_fee").maybeSingle()
  ]);
  const paymentRows=payments??[];const ledgerRows=ledger??[];const streamRows=streams??[];
  const grossByStream=new Map<string,{transactions:number;gross:number}>();
  for(const payment of paymentRows){
   const key=payment.revenue_stream_key||payment.order_type||"unclassified";
   const row=grossByStream.get(key)??{transactions:0,gross:0};
   row.transactions++;row.gross+=Number(payment.amount_kes||0);grossByStream.set(key,row);
  }
  const recognised=ledgerRows.filter(x=>String(x.account_code).startsWith("academy_")).reduce((sum,x)=>sum+Number(x.credit_kes||0),0);
  const instructorPayable=ledgerRows.filter(x=>x.account_code==="instructor_payable").reduce((sum,x)=>sum+Number(x.credit_kes||0),0);
  const institutionPayable=ledgerRows.filter(x=>x.account_code==="institution_payable").reduce((sum,x)=>sum+Number(x.credit_kes||0),0);
  const clearing=ledgerRows.filter(x=>x.account_code==="payment_clearing").reduce((sum,x)=>sum+Number(x.debit_kes||0),0);
  const postedIds=new Set(ledgerRows.map(x=>x.payment_transaction_id));
  const unposted=paymentRows.filter(x=>!postedIds.has(x.id));
  const rows=streamRows.map(stream=>({ ...stream,...(grossByStream.get(stream.stream_key)??{transactions:0,gross:0}) }));
  const fee=feeSetting?.value as {enabled?:boolean;rate_percent?:number;proposed_rate_percent?:number}|null;
  const fmt=(value:number)=>"KSh "+value.toLocaleString("en-KE",{minimumFractionDigits:2,maximumFractionDigits:2});
  if(paymentsError||ledgerError||streamsError)return <main className="rounded-2xl border border-[#e9e5dc] bg-white p-8"><h1 className="text-xl font-semibold">Revenue intelligence unavailable</h1><p className="mt-2 text-sm text-[#77736b]">The transaction register or financial ledger could not be loaded. Verify the latest financial migration and server database permissions.</p></main>;
  return <main className="space-y-6">
   <header><p className="text-[10px] font-extrabold uppercase tracking-[.2em] text-[#9a7940]">Founder · Financial intelligence</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Revenue & ledger intelligence</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-[#77736b]">Gross payment volume is shown separately from Academy-recognised revenue, instructor payables and institution settlements. Ledger entries are posted by verified payment callbacks.</p></header>
   <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
    {[{label:"Gross successful volume",value:fmt(paymentRows.filter(x=>x.currency==="KES").reduce((sum,x)=>sum+Number(x.amount_kes||0),0)),detail:paymentRows.length+" successful transactions in current view"},{label:"Academy-recognised revenue",value:fmt(recognised),detail:"Credited to Academy revenue accounts"},{label:"Instructor payable",value:fmt(instructorPayable),detail:"Separate from Academy revenue"},{label:"Institution payable",value:fmt(institutionPayable),detail:"Direct settlement workflow not yet enabled"}].map(item=><article key={item.label} className="rounded-xl border border-[#e8e3d9] bg-white p-5"><p className="text-[10px] font-bold uppercase tracking-wider text-[#8b857a]">{item.label}</p><p className="mt-3 text-xl font-bold text-[#25241f]">{item.value}</p><p className="mt-2 text-[10px] text-[#898377]">{item.detail}</p></article>)}
   </section>
   <section className="grid gap-3 sm:grid-cols-3">
    <article className="rounded-xl border border-[#e8e3d9] bg-white p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-[#8b857a]">Provider clearing debit</p><p className="mt-2 text-lg font-bold">{fmt(clearing)}</p></article>
    <article className="rounded-xl border border-[#e8e3d9] bg-white p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-[#8b857a]">Ledger-posted payments</p><p className="mt-2 text-lg font-bold">{postedIds.size.toLocaleString("en-KE")}</p></article>
    <article className="rounded-xl border border-[#e8e3d9] bg-white p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-[#8b857a]">Historical unposted payments</p><p className="mt-2 text-lg font-bold">{unposted.length.toLocaleString("en-KE")}</p><p className="mt-1 text-[10px] text-[#898377]">Legacy records pending a controlled backfill</p></article>
   </section>
   <section className="rounded-xl border border-[#eadfc8] bg-[#fffaf0] p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#98743b]">Institution transaction fee</p><h2 className="mt-1 text-base font-semibold text-[#292820]">Not approved · Disabled</h2></div><span className="rounded-full border border-amber-200 bg-white px-3 py-1 text-[10px] font-bold text-amber-800">0% applied</span></div><p className="mt-2 text-xs leading-5 text-[#6f685a]">Proposed reference: {Number(fee?.proposed_rate_percent??2)}%. The proposed fee is not charged. Institution-owned course proceeds are not treated as Academy revenue.</p></section>
   <section className="overflow-hidden rounded-xl border border-[#e8e3d9] bg-white">
    <div className="border-b border-[#eeeae2] px-5 py-4"><h2 className="text-sm font-bold">Revenue stream performance</h2><p className="mt-1 text-[10px] text-[#898377]">Gross transaction values by the twelve approved business-model categories</p></div>
    <div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-xs"><thead className="bg-[#faf9f6] text-[10px] uppercase tracking-wider text-[#8b857a]"><tr><th className="px-5 py-3">Revenue stream</th><th className="px-4 py-3">Lifecycle</th><th className="px-4 py-3 text-right">Transactions</th><th className="px-5 py-3 text-right">Gross volume</th></tr></thead><tbody className="divide-y divide-[#f0ede7]">{rows.map(stream=><tr key={stream.stream_key}><td className="px-5 py-3"><p className="font-semibold text-[#292820]">{stream.name}</p><p className="mt-1 text-[9px] text-[#9b9488]">{stream.stream_key}</p></td><td className="px-4 py-3"><span className="rounded-full bg-[#f5f1e8] px-2.5 py-1 text-[9px] font-semibold capitalize text-[#80602c]">{stream.status}{stream.enabled?" · enabled":""}</span></td><td className="px-4 py-3 text-right tabular-nums">{stream.transactions.toLocaleString("en-KE")}</td><td className="px-5 py-3 text-right font-semibold tabular-nums">{fmt(stream.gross)}</td></tr>)}</tbody></table></div>
   </section>
   <section className="overflow-hidden rounded-xl border border-[#e8e3d9] bg-white"><div className="border-b border-[#eeeae2] px-5 py-4"><h2 className="text-sm font-bold">Recent financial journal entries</h2><p className="mt-1 text-[10px] text-[#898377]">Latest {Math.min(ledgerRows.length,100)} posted lines · append-only</p></div>{ledgerRows.length?<div className="divide-y divide-[#f0ede7]">{ledgerRows.slice(0,100).map(entry=><article key={entry.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3"><div><p className="text-xs font-semibold text-[#292820]">{entry.account_code.replaceAll("_"," ")}</p><p className="mt-1 text-[10px] text-[#918a7e]">{streamRows.find(s=>s.stream_key===entry.revenue_stream_key)?.name??entry.revenue_stream_key} · {entry.payment_transaction_id.slice(0,8)}</p><p className="mt-1 text-[9px] text-[#a09a8e]">{new Date(entry.posted_at).toLocaleString("en-KE")}</p></div><div className="text-right text-xs font-bold tabular-nums"><p>{entry.debit_kes>0?"Dr "+fmt(Number(entry.debit_kes)):"Cr "+fmt(Number(entry.credit_kes))}</p></div></article>)}</div>:<p className="p-6 text-xs text-[#898377]">No financial journal entries have been posted yet.</p>}</section>
  </main>;
 }
 if(key==="analytics"||key==="command-center"||key==="revenue"||key==="wallets/wallets"||key==="instructor-admissions"){
  const [students,instructors,courses,institutions,payments,payouts]=await Promise.all([
   db.from("profiles").select("id",{count:"exact",head:true}).eq("role","student"),
   db.from("profiles").select("id",{count:"exact",head:true}).eq("role","instructor"),
   db.from("courses").select("id",{count:"exact",head:true}).eq("status","published"),
   db.from("institutions").select("id",{count:"exact",head:true}),
   db.from("payment_transactions").select("amount_kes,status").eq("status","succeeded").limit(5000),
   db.from("instructor_payout_requests").select("id,instructor_id,status,amount_kes,period_start,period_end,requested_at").order("requested_at",{ascending:false}).limit(200)
  ]);
  const paid=payments.data??[];const total=paid.reduce((sum,x)=>sum+Number(x.amount_kes||0),0);
  const metrics=[{label:"Students",value:students.count??0},{label:"Instructors",value:instructors.count??0},{label:"Published courses",value:courses.count??0},{label:"Institutions",value:institutions.count??0},{label:"Successful volume",value:"KSh "+total.toLocaleString("en-KE",{maximumFractionDigits:2})}];
  if(key==="instructor-admissions"){
   const {data:instructors}=await db.from("profiles").select("id,full_name,email,account_status,instructor_expertise,country,region,created_at").eq("role","instructor").order("created_at",{ascending:false}).limit(300);
   const rows=instructors??[];
   return <FounderOperations section="instructor-admissions" rows={rows} metrics={[...metrics,{label:"Instructor accounts",value:rows.length},{label:"Active",value:rows.filter(x=>x.account_status==="active").length},{label:"Suspended",value:rows.filter(x=>x.account_status==="suspended").length}]}/>;
  }
  if(key==="wallets/wallets"){
   const ids=[...new Set((payouts.data??[]).map(x=>x.instructor_id))];
   const {data:people}=ids.length?await db.from("profiles").select("id,full_name,email").in("id",ids):{data:[]};
   const names=new Map((people??[]).map(x=>[x.id,x.full_name||x.email]));
   const rows=(payouts.data??[]).map(x=>({...x,instructor_name:names.get(x.instructor_id)||"Instructor"}));
   return <FounderOperations section="payouts" rows={rows} metrics={[...metrics,{label:"Payout requests",value:rows.length},{label:"Awaiting review",value:rows.filter(x=>["requested","under_review"].includes(x.status)).length}]}/>;
  }
  return <FounderOperations section="command-center" rows={[]} metrics={metrics}/>;
 }
 return <main className="space-y-6"><Link href="/founder" className="text-[11px] font-bold text-[#987638]">← Founder command centre</Link><section className="rounded-2xl border border-[#e9e5dc] bg-white p-7 sm:p-9"><p className="text-[10px] font-extrabold uppercase tracking-[.2em] text-[#987638]">{page.group} · Founder OS</p><h1 className="mt-3 text-3xl font-semibold">{page.title}</h1><p className="mt-4 max-w-2xl text-sm leading-7 text-[#77736b]">{page.description}</p><div className="mt-8 rounded-xl border border-dashed border-[#d9cfbb] bg-[#fbfaf7] p-6"><p className="text-sm font-semibold text-[#4d473c]">This module is being brought online in the founder development pass.</p><p className="mt-2 text-xs leading-6 text-[#888176]">Founder access is enforced by the protected layout and server-side role verification. No unsupported control is presented as operational.</p></div></section></main>;
}
