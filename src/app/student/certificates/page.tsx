import Link from "next/link";
import { Award } from "lucide-react";
import { getStudentData } from "@/lib/student/data";
import { StudentPageHeader, EmptyState } from "@/components/student/student-shell";
import { MpesaPaidServiceCheckout } from "@/components/student/MpesaPaidServiceCheckout";
import { CertificateReplacementPanel } from "@/components/student/CertificateReplacementPanel";

export default async function CertificatesPage() {
 const { db, profile } = await getStudentData();
 const [{ data: certificates, error }, { data: completed }, { data: price }, { data: stream }, { data: replacementPrice }] = await Promise.all([
  db.from("certificates").select("id,course_id,enrollment_id,certificate_number,verification_code,issued_at,status").eq("student_id",profile.id).order("issued_at",{ascending:false}),
  db.from("enrollments").select("id,course_id").eq("student_id",profile.id).eq("status","completed"),
  db.from("commercial_price_catalogue").select("amount_kes,status").eq("price_key","certificate_completion").maybeSingle(),
  db.from("commercial_revenue_streams").select("status,enabled").eq("stream_key","certificates_verification").maybeSingle(),
  db.from("commercial_price_catalogue").select("amount_kes,status").eq("price_key","certificate_replacement").maybeSingle(),
 ]);
 const ids=(certificates??[]).map(c=>c.course_id);
 const certIds=(certificates??[]).map(c=>c.id);
 const courseIds=[...new Set([...(completed??[]).map(e=>e.course_id),...ids])];
 const [{data:courses},{data:replacementRequests}]=await Promise.all([
  courseIds.length?db.from("courses").select("id,title").in("id",courseIds):Promise.resolve({data:[]}),
  certIds.length?db.from("certificate_replacement_requests").select("id,certificate_id,status").eq("student_id",profile.id).in("certificate_id",certIds).order("created_at",{ascending:false}):Promise.resolve({data:[]}),
 ]);
 const names=new Map((courses??[]).map(c=>[c.id,c.title]));
 const requestByCertificate=new Map<string,{id:string;status:string}>();for(const r of replacementRequests??[])if(!requestByCertificate.has(r.certificate_id))requestByCertificate.set(r.certificate_id,{id:r.id,status:r.status});
 const issuedEnrollments=new Set((certificates??[]).map(c=>c.enrollment_id));
 const pending=(completed??[]).filter(e=>!issuedEnrollments.has(e.id));
 const canCheckout=price?.status==="approved"&&!!price.amount_kes&&stream?.status==="active"&&stream.enabled===true;
 const canReplace=replacementPrice?.status==="approved"&&!!replacementPrice.amount_kes&&stream?.status==="active"&&stream.enabled===true;
 return <>
  <StudentPageHeader eyebrow="Your achievements" title="Certificates" description="Your course completion certificates, public verification codes and replacement requests."/>
  {pending.length>0&&<section className="mb-6 rounded-2xl border border-[#e9e4da] bg-white p-5"><h2 className="text-sm font-bold">Eligible for a certificate</h2><p className="mt-1 text-xs text-[#77736b]">A certificate is issued after verified payment, using the Founder-approved price catalogue.</p><div className="mt-4 grid gap-3 md:grid-cols-2">{pending.map(e=><article key={e.id} className="rounded-xl border border-[#eeeae2] p-4"><h3 className="text-sm font-semibold">{names.get(e.course_id)||"Completed course"}</h3>{canCheckout?<><p className="mt-2 text-xs font-semibold">Certificate fee: KSh {Number(price!.amount_kes).toLocaleString("en-KE")}</p><MpesaPaidServiceCheckout serviceType="certificate" itemId={e.id} amountKes={Number(price!.amount_kes)} successHref="/student/certificates" label="certificate"/></>:<p className="mt-2 text-[10px] text-[#898377]">Certificate checkout is not yet active. Founder price approval and revenue-stream activation are required.</p>}</article>)}</div></section>}
  <div className="grid gap-3 md:grid-cols-2">{error?<p className="text-xs text-amber-800">Certificates could not be loaded.</p>:!certificates?.length?<EmptyState title="No certificates issued yet" description="Complete an eligible course and request a certificate when the service is active."/>:certificates.map(c=><article key={c.id} className="rounded-2xl border border-[#e9e4da] bg-white p-5"><Award className="text-[#a17b3a]" size={24}/><h2 className="mt-3 text-sm font-semibold">{names.get(c.course_id)||"Course completion"}</h2><p className="mt-1 text-[10px] text-[#77736b]">Certificate {c.certificate_number}</p><p className="mt-1 text-[10px] text-[#999286]">Issued {new Date(c.issued_at).toLocaleDateString("en-KE")}</p><p className="mt-2 text-[10px] text-[#77736b]">Verification code: <span className="font-mono font-semibold">{c.verification_code}</span></p><div className="mt-3 flex flex-wrap gap-3"><Link href={"/student/certificate-view?certificateId="+c.id} className="text-xs font-semibold text-[#927039]">View certificate →</Link><Link href={"/verify-certificate?code="+c.verification_code} className="text-xs font-semibold text-[#927039]">Public verification →</Link></div>{c.status==="active"&&<CertificateReplacementPanel certificateId={c.id} amountKes={Number(replacementPrice?.amount_kes||0)} canCheckout={canReplace} existingRequest={requestByCertificate.get(c.id)??null}/>}</article>)}</div>
 </>;
}
