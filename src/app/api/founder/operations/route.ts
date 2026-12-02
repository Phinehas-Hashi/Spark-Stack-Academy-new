import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const runtime="nodejs";
type Body={action?:string;id?:string;value?:string;title?:string;body?:string;audience?:string;expiresAt?:string;email?:string;fullName?:string;recipientEmail?:string;subject?:string};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
async function audit(db:ReturnType<typeof createSupabaseAdminClient>,actor:string,action:string,resource:string,id:string,metadata:Record<string,unknown>={}) {
 const {error}=await db.from("audit_logs").insert({actor_profile_id:actor,action,resource_type:resource,resource_id:id,metadata});
 if(error)console.error("Founder audit write failed:",error.message);
}
export async function POST(request:Request){
 let actor:string;
 try{const auth=await requireAcademyUser(["founder"]);actor=auth.profile.id;}
 catch{return NextResponse.json({error:"Founder authorization is required."},{status:403});}
 let body:Body;
 try{body=await request.json() as Body;}catch{return NextResponse.json({error:"Invalid request body."},{status:400});}
 const db=createSupabaseAdminClient();const action=String(body.action??"");const id=String(body.id??"");
 try{
  if(action==="founder-profile-update"){
   const fullName=String(body.fullName??"").trim().replace(/\s+/g," ");
   if(fullName.length<2||fullName.length>100)return NextResponse.json({error:"Enter a display name between 2 and 100 characters."},{status:400});
   const {error}=await db.from("profiles").update({full_name:fullName,updated_at:new Date().toISOString()}).eq("id",actor);
   if(error)throw error;await audit(db,actor,"founder_profile_updated","profiles",actor,{full_name:fullName});
   return NextResponse.json({ok:true,message:"Founder profile updated."});
  }
  if(action==="commission-update"){
   const percent=Number(body.value);
   if(!Number.isInteger(percent)||percent<0||percent>100)return NextResponse.json({error:"Commission must be a whole percentage from 0 to 100."},{status:400});
   const {data:current,error:readError}=await db.from("commercial_settings").select("value").eq("setting_key","marketplace_commission").maybeSingle();
   if(readError)throw readError;
   const previous=current?.value as Record<string,unknown>|null;
   const value={...(previous??{}),rate:percent/100,academy_percent:percent,instructor_percent:100-percent};
   const {error}=await db.from("commercial_settings").upsert({setting_key:"marketplace_commission",value,description:"Founder-controlled default marketplace commission. Historical ledger entries retain their original rate.",updated_by:actor,updated_at:new Date().toISOString()},{onConflict:"setting_key"});
   if(error)throw error;
   await audit(db,actor,"founder_commission_updated","commercial_settings","marketplace_commission",{previous_rate:previous?.rate??null,new_rate:percent/100});
   return NextResponse.json({ok:true,message:"Marketplace commission updated."});
  }
  if(action==="admin-grant-by-email"){
   const email=String(body.email??"").trim().toLowerCase();
   if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return NextResponse.json({error:"Enter a valid existing Academy account email."},{status:400});
   const {data:target,error:lookup}=await db.from("profiles").select("id,role,account_status,email").eq("email",email).maybeSingle();
   if(lookup||!target)return NextResponse.json({error:"No Academy profile exists for this email. The person must register first."},{status:404});
   if(target.role==="founder"||target.id===actor)return NextResponse.json({error:"Founder access cannot be changed here."},{status:403});
   if(target.account_status!=="active")return NextResponse.json({error:"Only active Academy accounts can be granted administrator access."},{status:409});
   const {error}=await db.from("profiles").update({role:"admin",updated_at:new Date().toISOString()}).eq("id",target.id);
   if(error)throw error;await audit(db,actor,"founder_admin_granted","profiles",target.id,{email:target.email,previous_role:target.role});
   return NextResponse.json({ok:true,message:"Administrator access granted to the existing account."});
  }
  if(action==="account-status"||action==="admin-role"){
   if(!uuid.test(id))return NextResponse.json({error:"Select a valid account."},{status:400});
   const {data:target,error:lookup}=await db.from("profiles").select("id,role,account_status,email").eq("id",id).maybeSingle();
   if(lookup||!target)return NextResponse.json({error:"Account not found."},{status:404});
   if(target.role==="founder"||target.id===actor)return NextResponse.json({error:"Founder access cannot be changed from this workspace."},{status:403});
   if(action==="account-status"){
    const value=String(body.value??"");
    if(!["active","suspended","disabled"].includes(value))return NextResponse.json({error:"Unsupported account status."},{status:400});
    const {error}=await db.from("profiles").update({account_status:value,updated_at:new Date().toISOString()}).eq("id",id);
    if(error)throw error;await audit(db,actor,"founder_account_status_changed","profiles",id,{from:target.account_status,to:value});
    return NextResponse.json({ok:true,message:"Account status updated."});
   }
   const requestedRole=String(body.value??"");
   if(requestedRole==="admin"){
    if(target.role==="admin")return NextResponse.json({error:"This account is already an administrator."},{status:409});
    const {error}=await db.from("profiles").update({role:"admin",updated_at:new Date().toISOString()}).eq("id",id);
    if(error)throw error;await audit(db,actor,"founder_admin_granted","profiles",id,{email:target.email,previous_role:target.role});
    return NextResponse.json({ok:true,message:"Administrator access granted."});
   }
   if(requestedRole!=="student"||target.role!=="admin")return NextResponse.json({error:"Unsupported administrator role change."},{status:400});
   const {data:grant}=await db.from("audit_logs").select("metadata").eq("action","founder_admin_granted").eq("resource_type","profiles").eq("resource_id",id).order("created_at",{ascending:false}).limit(1).maybeSingle();
   const metadata=grant?.metadata as {previous_role?:string}|null;
   const restoredRole=metadata?.previous_role;
   if(typeof restoredRole!=="string"||!new Set<string>(["student","instructor","institution_owner","institution_staff"]).has(restoredRole))return NextResponse.json({error:"The account's original role cannot be verified. Revoke manually after reviewing its audit history."},{status:409});
   const {error}=await db.from("profiles").update({role:restoredRole,updated_at:new Date().toISOString()}).eq("id",id);
   if(error)throw error;await audit(db,actor,"founder_admin_revoked","profiles",id,{email:target.email,from:"admin",to:restoredRole});
   return NextResponse.json({ok:true,message:"Administrator access revoked. The original account role was restored."});
  }
  if(action==="institution-status"){
   if(!uuid.test(id))return NextResponse.json({error:"Select a valid institution."},{status:400});
   const value=String(body.value??"");
   if(!["under_review","approved","rejected","suspended"].includes(value))return NextResponse.json({error:"Unsupported institution status."},{status:400});
   const {data:institution,error:lookup}=await db.from("institutions").select("id,name,created_by,application_status").eq("id",id).maybeSingle();
   if(lookup||!institution)return NextResponse.json({error:"Institution application not found."},{status:404});
   let ownerId:string|null=null;let ownerPreviousRole:string|null=null;
   if(value==="approved"){
    const {data:owner,error:ownerError}=await db.from("profiles").select("id,account_status,role").eq("id",institution.created_by).maybeSingle();
    if(ownerError)throw ownerError;
    if(!owner||owner.account_status!=="active")return NextResponse.json({error:"The institution applicant must have an active Academy account before approval."},{status:409});
    if(owner.role==="founder"||owner.role==="admin")return NextResponse.json({error:"A privileged Academy account cannot be converted into an institution owner."},{status:409});
    ownerId=owner.id;ownerPreviousRole=owner.role;
   }
   const now=new Date();const trialEnd=new Date(now.getTime()+14*86400000);
   const patch:Record<string,unknown>={application_status:value};
   if(value==="approved"){patch.trial_started_at=now.toISOString();patch.trial_ends_at=trialEnd.toISOString();patch.billing_status="trial";}
   const {error}=await db.from("institutions").update(patch).eq("id",id);if(error)throw error;
   if(ownerId){
    const {error:roleError}=await db.from("profiles").update({role:"institution_owner",updated_at:new Date().toISOString()}).eq("id",ownerId);if(roleError)throw roleError;
    const {error:memberError}=await db.from("institution_members").upsert({institution_id:id,profile_id:ownerId,member_role:"owner",status:"active"},{onConflict:"institution_id,profile_id"});
    if(memberError)throw memberError;
   }
   await audit(db,actor,"founder_institution_application_"+value,"institutions",id,{name:institution.name,previous_status:institution.application_status});
   return NextResponse.json({ok:true,message:value==="approved"?"Institution approved. A 14-day trial has been started.":"Institution application status updated."});
  }
  if(action==="course-status"){
   if(!uuid.test(id))return NextResponse.json({error:"Select a valid course."},{status:400});
   const value=String(body.value??"");
   if(!["under_review","published","rejected","archived"].includes(value))return NextResponse.json({error:"Unsupported course status."},{status:400});
   const {data:course,error:lookup}=await db.from("courses").select("id,title,status").eq("id",id).maybeSingle();
   if(lookup||!course)return NextResponse.json({error:"Course not found."},{status:404});
   const patch:Record<string,unknown>={status:value,updated_at:new Date().toISOString()};
   if(value==="published")patch.published_at=new Date().toISOString();
   const {error}=await db.from("courses").update(patch).eq("id",id);if(error)throw error;
   await audit(db,actor,"founder_course_status_changed","courses",id,{title:course.title,from:course.status,to:value});
   return NextResponse.json({ok:true,message:"Course status updated."});
  }
  if(action==="payout-status"){
   if(!uuid.test(id))return NextResponse.json({error:"Select a valid payout request."},{status:400});
   const value=String(body.value??"");
   if(!["under_review","approved","rejected"].includes(value))return NextResponse.json({error:"Unsupported payout review status."},{status:400});
   const {data:payout,error:lookup}=await db.from("instructor_payout_requests").select("id,status,instructor_id,amount_kes").eq("id",id).maybeSingle();
   if(lookup||!payout)return NextResponse.json({error:"Payout request not found."},{status:404});
   if(!["requested","under_review"].includes(payout.status))return NextResponse.json({error:"This payout request has already moved beyond the review stage."},{status:409});
   const {error}=await db.from("instructor_payout_requests").update({status:value,reviewed_by:actor,reviewed_at:new Date().toISOString()}).eq("id",id);
   if(error)throw error;
   await audit(db,actor,"founder_payout_request_"+value,"instructor_payout_requests",id,{instructor_id:payout.instructor_id,amount_kes:payout.amount_kes,previous_status:payout.status});
   return NextResponse.json({ok:true,message:value==="approved"?"Payout request approved for separate disbursement processing.":value==="rejected"?"Payout request rejected.":"Payout request moved to review."});
  }
  if(action==="ticket-status"){
   if(!uuid.test(id))return NextResponse.json({error:"Select a valid support case."},{status:400});
   const value=String(body.value??"");
   if(!["open","in_progress","waiting","resolved","closed"].includes(value))return NextResponse.json({error:"Unsupported case status."},{status:400});
   const {error}=await db.from("support_tickets").update({status:value,updated_at:new Date().toISOString()}).eq("id",id);
   if(error)throw error;await audit(db,actor,"founder_support_ticket_status_changed","support_tickets",id,{status:value});
   return NextResponse.json({ok:true,message:"Support case updated."});
  }
  if(action==="founder-message-send"){
   const recipientEmail=String(body.recipientEmail??"").trim().toLowerCase();
   const subject=String(body.subject??"").trim();
   const message=String(body.body??"").trim();
   if(!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(recipientEmail)||subject.length<2||subject.length>160||message.length<2||message.length>5000)return NextResponse.json({error:"Enter a valid recipient email, subject and message."},{status:400});
   const {data:recipient,error:recipientError}=await db.from("profiles").select("id,full_name,account_status").eq("email",recipientEmail).maybeSingle();
   if(recipientError)throw recipientError;
   if(!recipient||recipient.account_status!=="active")return NextResponse.json({error:"No active Academy account exists for this email."},{status:404});
   if(recipient.id===actor)return NextResponse.json({error:"Choose another Academy account."},{status:400});
   const {data:conversation,error:conversationError}=await db.from("conversations").insert({subject,created_by:actor}).select("id").single();
   if(conversationError)throw conversationError;
   const {error:membersError}=await db.from("conversation_members").insert([{conversation_id:conversation.id,profile_id:actor},{conversation_id:conversation.id,profile_id:recipient.id}]);
   if(membersError){await db.from("conversations").delete().eq("id",conversation.id);throw membersError;}
   const {error:messageError}=await db.from("messages").insert({conversation_id:conversation.id,sender_id:actor,body:message});
   if(messageError){await db.from("conversations").delete().eq("id",conversation.id);throw messageError;}
   await audit(db,actor,"founder_message_sent","conversations",conversation.id,{recipient_id:recipient.id,recipient_email:recipientEmail,subject});
   return NextResponse.json({ok:true,message:"Founder message sent to the Academy inbox."},{status:201});
  }
  if(action==="announcement-create"){
   const title=String(body.title??"").trim();const message=String(body.body??"").trim();const audience=String(body.audience??"all");
   if(title.length<3||title.length>140||message.length<3||message.length>5000||!["all","students","instructors","admins"].includes(audience))return NextResponse.json({error:"Enter a valid title, message and audience."},{status:400});
   const expiresAt=body.expiresAt?new Date(body.expiresAt+"T23:59:59.000Z"):null;
   if(expiresAt&&(!Number.isFinite(expiresAt.getTime())||expiresAt.getTime()<=Date.now()))return NextResponse.json({error:"Expiry date must be in the future."},{status:400});
   const {data:created,error}=await db.from("announcements").insert({created_by:actor,title,body:message,audience,published_at:new Date().toISOString(),expires_at:expiresAt?.toISOString()??null}).select("id").single();
   if(error)throw error;
   let recipientsQuery=db.from("profiles").select("id").eq("account_status","active").neq("role","founder");
   if(audience==="students"||audience==="instructors"||audience==="admins")recipientsQuery=recipientsQuery.eq("role",audience==="admins"?"admin":audience.slice(0,-1));
   const {data:recipients,error:recipientError}=await recipientsQuery.limit(10000);
   if(recipientError)console.error("Announcement recipient lookup failed:",recipientError.message);
   else if(recipients?.length){const notificationRows=recipients.map(person=>({recipient_id:person.id,notification_type:"announcement",title,body:message,metadata:{announcement_id:created.id,audience}}));const {error:notificationError}=await db.from("notifications").insert(notificationRows);if(notificationError)console.error("Announcement notification delivery failed:",notificationError.message);}
   await audit(db,actor,"founder_announcement_published","announcements",created.id,{title,audience,recipient_count:recipients?.length??0});
   return NextResponse.json({ok:true,message:"Announcement published and queued to in-app notifications."});
  }
  return NextResponse.json({error:"Unsupported founder operation."},{status:400});
 }catch(error){
  console.error("Founder operation failed:",error instanceof Error?error.message:"Unknown error");
  return NextResponse.json({error:"The operation could not be completed. No success was recorded."},{status:500});
 }
}
