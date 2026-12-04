import{NextResponse}from"next/server";
import{requireAcademyUser}from"@/lib/auth/require-user";
import{createSupabaseAdminClient}from"@/lib/supabase/server";
export async function POST(request:Request){
 const f=await request.formData(),id=String(f.get("quizId")||""),back=new URL("/instructor/quizzes",request.url);
 try{
  const {profile}=await requireAcademyUser(["instructor"]),db=createSupabaseAdminClient();
  const {data:q}=await db.from("quizzes").select("id,status,is_paid,pricing_key").eq("id",id).eq("instructor_id",profile.id).maybeSingle();
  if(!q||q.status!=="draft")return NextResponse.redirect(back,303);
  if(q.is_paid){const {data:price}=await db.from("commercial_price_catalogue").select("status,amount_kes").eq("price_key",q.pricing_key).maybeSingle();if(!price||price.status!=="approved"||!price.amount_kes){back.searchParams.set("error","price-not-approved");return NextResponse.redirect(back,303);}}
  const {count}=await db.from("quiz_questions").select("id",{count:"exact",head:true}).eq("quiz_id",id);
  if(!count)return NextResponse.redirect(back,303);
  const {error}=await db.from("quizzes").update({status:"published"}).eq("id",id).eq("instructor_id",profile.id);
  if(error)throw error;return NextResponse.redirect(back,303);
 }catch{return NextResponse.redirect(back,303);}
}