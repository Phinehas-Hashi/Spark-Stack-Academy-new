import { notFound } from "next/navigation";
import { isSparkVerifiedEnabled } from "@/lib/verification/feature-flag";
import Link from "next/link";
import type { ReactNode } from "react";
import InstitutionMemberLinker from "@/components/institution/InstitutionMemberLinker";
import InstitutionBulkStudentImport from "@/components/institution/InstitutionBulkStudentImport";
import InstitutionInvitationManager from "@/components/institution/InstitutionInvitationManager";
import InstitutionDepartmentManager from "@/components/institution/InstitutionDepartmentManager";
import { InstitutionMerchantFinance } from "@/components/institution/InstitutionMerchantFinance";
import { InstitutionInvoiceCheckout } from "@/components/institution/InstitutionInvoiceCheckout";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { hasInstitutionPermission, type InstitutionPermission } from "@/lib/institution/permissions";
import { AccountPreferences } from "@/components/settings/AccountPreferences";
import { InstitutionShell } from "@/components/institution/institution-shell";
import { InstitutionSparkAIWorkspace } from "@/components/institution/InstitutionSparkAIWorkspace";
import { InstitutionCsvExport } from "@/components/institution/InstitutionCsvExport";
import { InstitutionAnnouncements } from "@/components/institution/InstitutionAnnouncements";
import { InstitutionMemberDirectory } from "@/components/institution/InstitutionMemberDirectory";
import { SparkVerificationApplication } from "@/components/verification/SparkVerificationApplication";
import { getInstitutionSparkVerification } from "@/lib/verification/read";
import { getSparkAIGatewayToken } from "@/lib/spark-ai/server";

const navigation = [
  ["overview", "Overview", "◫"], ["spark-ai", "Spark AI", "✦"], ["organisation", "Organisation", "▦"],
  ["departments", "Departments", "▤"], ["students", "Students", "♙"],
  ["staff", "Staff & instructors", "♧"], ["courses", "Courses", "▣"],
  ["enrolments", "Enrolments", "☷"], ["finance", "Finance & billing", "◇"],
  ["reports", "Reports", "▥"], ["communications", "Communications", "✉"],
  ["settings", "Settings", "⚙"], ["verification", "Spark Verified", "✓"],
] as const;

// Supabase select results are dynamically shaped by each section's projection.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
const money = (value: number | string | null | undefined) =>
  new Intl.NumberFormat("en-KE", { style: "currency", currency: "KES", maximumFractionDigits: 0 }).format(Number(value ?? 0));
const date = (value?: string | null) => value ? new Date(value).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" }) : "—";

function Stat({ label, value, note }: { label: string; value: string | number; note: string }) {
  return <div className="rounded-2xl border border-[#e9e4da] bg-white p-5 shadow-[0_8px_30px_rgba(24,24,20,.035)]"><p className="text-[11px] font-semibold uppercase tracking-[.16em] text-[#8c877d]">{label}</p><p className="mt-3 text-3xl font-semibold tracking-tight text-[#22231f]">{value}</p><p className="mt-2 text-xs text-[#8c877d]">{note}</p></div>;
}
function SectionTitle({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return <div className="mb-7"><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#a27e3f]">{eyebrow}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#22231f]">{title}</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-[#77766f]">{description}</p></div>;
}
function Empty({ title, detail }: { title: string; detail: string }) {
  return <div className="rounded-2xl border border-dashed border-[#d9d1c2] bg-[#fbfaf7] px-6 py-10 text-center"><p className="font-semibold text-[#35352f]">{title}</p><p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-[#858177]">{detail}</p></div>;
}
function Table({ headers, rows }: { headers: string[]; rows: (string | number)[][] }) {
  return <div className="overflow-hidden rounded-2xl border border-[#e9e4da] bg-white"><div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead className="bg-[#f8f7f3] text-[10px] uppercase tracking-[.14em] text-[#858177]"><tr>{headers.map(h => <th key={h} className="px-5 py-4 font-semibold">{h}</th>)}</tr></thead><tbody className="divide-y divide-[#f0ede7]">{rows.length ? rows.map((row,i)=><tr key={i} className="text-[#46463f]">{row.map((cell,j)=><td key={j} className="px-5 py-4">{cell}</td>)}</tr>) : <tr><td colSpan={headers.length} className="px-5 py-10 text-center text-sm text-[#89857b]">No records to display yet.</td></tr>}</tbody></table></div></div>;
}

export default async function InstitutionDashboard({ searchParams }: { searchParams: Promise<{ view?: string; institutionId?: string }> }) {
  const { profile } = await requireAcademyUser(["institution_owner", "institution_staff"]);
  const db = createSupabaseAdminClient();
  const params = await searchParams;
  const requestedInstitutionId = params.institutionId;
  const requestedView = params.view ?? "overview";
  if (requestedView === "verification" && !isSparkVerifiedEnabled()) notFound();

  const { data: memberships } = await db.from("institution_members").select("institution_id,member_role,created_at").eq("profile_id", profile.id).eq("status", "active").order("created_at", { ascending: true });
  const membershipRows = memberships ?? [];
  const membership = requestedInstitutionId
    ? membershipRows.find(m => m.institution_id === requestedInstitutionId) ?? null
    : membershipRows.length === 1 ? membershipRows[0] : null;
  if (requestedInstitutionId && membershipRows.length && !membership) {
    return <main className="min-h-screen bg-[#f6f5f1] px-6 py-16"><div className="mx-auto max-w-3xl rounded-3xl border border-[#e8e1d5] bg-white p-10"><h1 className="text-2xl font-semibold">Institution workspace unavailable</h1><p className="mt-3 text-sm text-[#77766f]">Your account is not an active member of the selected institution.</p><Link href="/institution" className="mt-6 inline-flex text-sm font-semibold text-[#987638]">Choose another workspace</Link></div></main>;
  }
  if (membershipRows.length > 1 && !membership) {
    const { data: available } = await db.from("institutions").select("id,name,legal_name,application_status").in("id", membershipRows.map(m => m.institution_id));
    return <main className="min-h-screen bg-[#f6f5f1] px-6 py-16"><div className="mx-auto max-w-3xl"><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#a27e3f]">Institution access</p><h1 className="mt-3 text-3xl font-semibold text-[#24241f]">Choose an institution workspace</h1><p className="mt-3 text-sm text-[#77766f]">Select the organisation you want to manage. Each workspace has separate members, courses, invoices and merchant accounts.</p><div className="mt-7 grid gap-3">{(available ?? []).map(org => <Link key={org.id} href={`/institution?institutionId=${org.id}`} className="rounded-2xl border border-[#e8e1d5] bg-white p-5 transition hover:border-[#c7a66b]"><p className="font-semibold text-[#292a25]">{org.name}</p><p className="mt-1 text-xs text-[#898377]">{org.legal_name || "Institution workspace"} · {org.application_status}</p><span className="mt-4 inline-flex text-xs font-bold text-[#987638]">Open workspace →</span></Link>)}</div></div></main>;
  }
  const { data: owned } = membershipRows.length ? { data: null } : await db.from("institutions").select("id,name,legal_name,registration_number,application_status,billing_status,billing_cycle,onboarding_fee_paid_at,next_billing_at,trial_ends_at,created_at,application_reference,requested_information,created_by").eq("created_by", profile.id).limit(1).maybeSingle();
  if (!membershipRows.length && requestedInstitutionId && requestedInstitutionId !== owned?.id) return <main className="min-h-screen bg-[#f6f5f1] px-6 py-16"><div className="mx-auto max-w-3xl rounded-3xl border border-[#e8e1d5] bg-white p-10"><h1 className="text-2xl font-semibold">Institution workspace unavailable</h1><p className="mt-3 text-sm text-[#77766f]">This workspace is not linked to your account.</p><Link href="/institution" className="mt-6 inline-flex text-sm font-semibold text-[#987638]">Return to your workspace</Link></div></main>;
  const institutionId = membership?.institution_id ?? owned?.id;
  const { data: institution } = institutionId ? await db.from("institutions").select("id,name,legal_name,registration_number,application_status,billing_status,billing_cycle,onboarding_fee_paid_at,next_billing_at,trial_ends_at,created_at,application_reference,requested_information,created_by").eq("id", institutionId).maybeSingle() : { data: null };

  if (!institutionId || !institution) {
    return <main className="min-h-screen bg-[#f6f5f1] px-6 py-16"><div className="mx-auto max-w-3xl rounded-3xl border border-[#e8e1d5] bg-white p-10"><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#a27e3f]">Institution workspace</p><h1 className="mt-3 text-3xl font-semibold text-[#24241f]">Your institution is not linked yet</h1><p className="mt-3 max-w-xl text-sm leading-7 text-[#77766f]">Submit an institution application or contact the Academy team to connect your approved organisation to this account.</p><Link href="/institution/register" className="mt-7 inline-flex rounded-xl bg-[#292a25] px-5 py-3 text-sm font-semibold text-white">Start institution application</Link></div></main>;
  }

  const activeRole = membership?.member_role ?? "owner";
  const navPermissions: Partial<Record<string, InstitutionPermission>> = {
    "spark-ai": "reports.read", organisation: "members.read", departments: "departments.read", students: "students.read",
    staff: "members.read", courses: "courses.read", enrolments: "enrolments.read",
    finance: "finance.read", reports: "reports.read", communications: "communications.manage",
    settings: "settings.manage",
  };
  const visibleNavigation = navigation.filter(([key]) => {
    if (key === "verification") return isSparkVerifiedEnabled() && profile.role === "institution_owner" && (membership?.member_role === "owner" || institution.created_by === profile.id);
    const permission = navPermissions[key];
    if (key === "spark-ai" && !membership && institution.created_by === profile.id) return true;
    return !permission || (!!membership && hasInstitutionPermission(activeRole, permission));
  });
  const view = visibleNavigation.some(item => item[0] === requestedView) ? requestedView : "overview";
  const [membersResult, coursesResult, enrolmentsResult, invoicesResult, announcementsResult] = await Promise.all([
    membership && hasInstitutionPermission(activeRole, "members.read")
      ? db.from("institution_members").select("profile_id,member_role,status,created_at").eq("institution_id", institutionId).order("created_at", { ascending: false }).limit(2000)
      : Promise.resolve({ data: [] as Row[] }),
    membership && hasInstitutionPermission(activeRole, "courses.read")
      ? db.from("courses").select("id,title,status,price_kes,created_at,instructor_id").eq("institution_id", institutionId).order("created_at", { ascending: false }).limit(100)
      : Promise.resolve({ data: [] as Row[] }),
    membership && hasInstitutionPermission(activeRole, "enrolments.read")
      ? db.from("enrollments").select("id,status,student_id,course_id,enrolled_at", { count: "exact" }).eq("institution_id", institutionId).order("created_at", { ascending: false }).limit(100)
      : Promise.resolve({ data: [] as Row[], count: 0 }),
    membership && hasInstitutionPermission(activeRole, "finance.read")
      ? db.from("institution_invoices").select("id,invoice_number,status,total_kes,due_at,created_at").eq("institution_id", institutionId).order("created_at", { ascending: false }).limit(50)
      : Promise.resolve({ data: [] as Row[] }),
    membership && hasInstitutionPermission(activeRole, "communications.manage")
      ? db.from("announcements").select("id,title,body,audience,published_at,created_at").eq("institution_id", institutionId).order("created_at", { ascending: false }).limit(30)
      : Promise.resolve({ data: [] as Row[] }),
  ]);
  const members: Row[] = membersResult.data ?? [];
  const courses: Row[] = coursesResult.data ?? [];
  const enrolments: Row[] = enrolmentsResult.data ?? [];
  const invoices: Row[] = invoicesResult.data ?? [];
  const announcements: Row[] = announcementsResult.data ?? [];
  const memberIds = members.map(m => m.profile_id).filter(Boolean);
  const memberIdBatches: string[][] = [];
  for (let index = 0; index < memberIds.length; index += 200) memberIdBatches.push(memberIds.slice(index, index + 200));
  const profileBatches = await Promise.all(memberIdBatches.map(ids => db.from("profiles").select("id,full_name,email,role,account_status").in("id", ids)));
  const profiles = profileBatches.flatMap(result => result.data ?? []);
  const profileMap: Record<string, Row> = Object.fromEntries(profiles.map((p: Row) => [p.id, p]));
  const studentCount = members.filter(m => m.member_role === "student" && m.status === "active").length;
  const staffCount = members.filter(m => ["owner","admin","department_manager","finance_manager","moderator","staff"].includes(m.member_role) && m.status === "active").length;
  const instructorCount = members.filter(m => m.member_role === "instructor" && m.status === "active").length;
  const outstanding = invoices.filter(i => ["issued","partially_paid","overdue"].includes(i.status)).reduce((sum,i)=>sum+Number(i.total_kes ?? 0),0);
  const activeCourses = courses.filter(c => c.status === "published").length;
  const statusTone = institution.application_status === "approved" ? "bg-[#e8f2e9] text-[#39744a]" : "bg-[#f8f0df] text-[#8d682a]";

  let section: ReactNode;
  if (view === "overview") {
    section = <><div className="relative mb-7 overflow-hidden rounded-[26px] bg-[#171815] px-6 py-7 text-white shadow-[0_18px_50px_rgba(18,18,15,.12)] sm:px-8 sm:py-9"><div className="pointer-events-none absolute -right-12 -top-24 h-72 w-72 rounded-full border border-[#d7b66f]/20"/><div className="pointer-events-none absolute -right-2 -top-14 h-52 w-52 rounded-full border border-[#d7b66f]/10"/><div className="relative flex flex-col justify-between gap-6 md:flex-row md:items-end"><div className="max-w-2xl"><p className="text-[9px] font-extrabold uppercase tracking-[.24em] text-[#d7b66f]">Institution command centre</p><h1 className="mt-3 text-3xl font-bold tracking-[-.035em] sm:text-[38px]">{institution.name}</h1><p className="mt-3 max-w-xl text-[13px] leading-6 text-white/60">Your organisation at a glance. Coordinate learners, teaching teams, academic activity and institutional services from one workspace.</p></div><div className="relative min-w-[190px] rounded-2xl border border-white/10 bg-white/[.05] p-4 backdrop-blur-sm"><p className="text-[9px] font-bold uppercase tracking-[.18em] text-white/45">Institution status</p><span className={`mt-2 inline-flex rounded-full px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider ${statusTone}`}>{institution.application_status.replace("_"," ")}</span><p className="mt-3 text-[10px] text-white/50">Billing · <span className="font-semibold capitalize text-white/80">{(institution.billing_status ?? "not_configured").replaceAll("_"," ")}</span></p></div></div><div className="relative mt-6 flex flex-wrap gap-2"><Link href={`/institution?view=students&institutionId=${institutionId}`} className="rounded-lg bg-[#d7b66f] px-4 py-2.5 text-[10px] font-extrabold text-[#171611] transition hover:bg-[#e5c985]">Manage learners</Link><Link href={`/institution?view=staff&institutionId=${institutionId}`} className="rounded-lg border border-white/15 bg-white/[.04] px-4 py-2.5 text-[10px] font-bold text-white/85 transition hover:bg-white/10">Manage team</Link><Link href={`/institution?view=reports&institutionId=${institutionId}`} className="rounded-lg border border-white/15 bg-white/[.04] px-4 py-2.5 text-[10px] font-bold text-white/85 transition hover:bg-white/10">View reports</Link>{institution.application_status === "more_information_required" && <Link href="/institution/register" className="rounded-lg border border-amber-300/30 bg-amber-300/10 px-4 py-2.5 text-[10px] font-bold text-amber-100 transition hover:bg-amber-300/15">Update application</Link>}</div></div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Active learners" value={studentCount} note="Institution-linked student accounts"/><Stat label="Teaching team" value={instructorCount} note="Active institution instructors"/><Stat label="Active courses" value={activeCourses} note={`${courses.length} total institution courses`}/><Stat label="Enrolments" value={enrolmentsResult.count ?? enrolments.length} note="Across institution-linked courses"/></div>
      <div className="mt-6 grid gap-5 xl:grid-cols-[1.35fr_.85fr]"><div className="rounded-2xl border border-[#e9e4da] bg-white p-6"><div className="flex items-center justify-between"><div><p className="text-[10px] font-bold uppercase tracking-[.17em] text-[#a27e3f]">Learning portfolio</p><h2 className="mt-1 text-lg font-semibold text-[#292a25]">Recent courses</h2></div><Link href={`/institution?view=courses&institutionId=${institutionId}`} className="text-xs font-semibold text-[#9b783d]">View all →</Link></div><div className="mt-5 space-y-3">{courses.slice(0,5).map(c=><div key={c.id} className="flex items-center justify-between gap-4 border-b border-[#f0ede7] pb-3 last:border-0"><div><p className="text-sm font-semibold text-[#373831]">{c.title}</p><p className="mt-1 text-xs text-[#8a867c]">Created {date(c.created_at)}</p></div><span className="rounded-full bg-[#f3f1eb] px-3 py-1 text-[10px] font-semibold text-[#77736a]">{c.status}</span></div>)}{!courses.length && <Empty title="Your course portfolio is ready to begin" detail="Institution-linked courses will appear here when an instructor is assigned to your organisation."/>}</div></div>
      <div className="rounded-2xl border border-[#e9e4da] bg-white p-6"><p className="text-[10px] font-bold uppercase tracking-[.17em] text-[#a27e3f]">Account & billing</p><h2 className="mt-1 text-lg font-semibold text-[#292a25]">Institution account</h2><div className="mt-5 space-y-4 text-sm"><div className="flex justify-between gap-3"><span className="text-[#858177]">Billing plan</span><strong className="text-[#34352e]">{institution.billing_cycle ?? "Not selected"}</strong></div><div className="flex justify-between gap-3"><span className="text-[#858177]">Next billing date</span><strong className="text-[#34352e]">{date(institution.next_billing_at)}</strong></div><div className="flex justify-between gap-3"><span className="text-[#858177]">Outstanding invoices</span><strong className="text-[#34352e]">{money(outstanding)}</strong></div><div className="flex justify-between gap-3"><span className="text-[#858177]">Trial ends</span><strong className="text-[#34352e]">{date(institution.trial_ends_at)}</strong></div></div><Link href={`/institution?view=finance&institutionId=${institutionId}`} className="mt-6 inline-flex text-xs font-semibold text-[#9b783d]">Open billing centre →</Link></div></div>
      <div className="mt-6 grid gap-4 sm:grid-cols-3"><Link href={`/institution?view=staff&institutionId=${institutionId}`} className="rounded-2xl border border-[#e9e4da] bg-white p-5 hover:border-[#c9ad77]"><p className="text-xs text-[#8a867c]">People & access</p><p className="mt-2 text-xl font-semibold text-[#292a25]">{staffCount + instructorCount} team members</p><p className="mt-2 text-xs text-[#9b783d]">Manage team →</p></Link><Link href={`/institution?view=students&institutionId=${institutionId}`} className="rounded-2xl border border-[#e9e4da] bg-white p-5 hover:border-[#c9ad77]"><p className="text-xs text-[#8a867c]">Learner administration</p><p className="mt-2 text-xl font-semibold text-[#292a25]">{studentCount} active learners</p><p className="mt-2 text-xs text-[#9b783d]">Open learner register →</p></Link><Link href={`/institution?view=reports&institutionId=${institutionId}`} className="rounded-2xl border border-[#e9e4da] bg-white p-5 hover:border-[#c9ad77]"><p className="text-xs text-[#8a867c]">Academic reporting</p><p className="mt-2 text-xl font-semibold text-[#292a25]">{enrolments.length} recent records</p><p className="mt-2 text-xs text-[#9b783d]">View reporting →</p></Link></div></>;
  } else if (view === "spark-ai") {
    section = <><SectionTitle eyebrow="Institution intelligence" title="Spark AI" description="A private assistant for institution-scoped academic activity, operations and reporting. Context is restricted by your active institution role."/><InstitutionSparkAIWorkspace enabled={process.env.SPARK_AI_ENABLED === "true" && Boolean(getSparkAIGatewayToken())} institutionId={institutionId}/></>;
  } else if (view === "verification") {
    section = <><SectionTitle eyebrow="Identity & credibility" title="Spark Verified" description="Submit institution registration and authorised representative evidence for Founder review."/><SparkVerificationApplication role="institution" institutionId={institutionId} accountName={institution.name}/></>;
  } else if (view === "organisation") {
    section = <><SectionTitle eyebrow="Organisation identity" title="Institution profile" description="Review the registered identity and verification status associated with this workspace."/><div className="grid gap-4 md:grid-cols-2">{[["Trading name",institution.name],["Legal name",institution.legal_name ?? "Not provided"],["Registration number",institution.registration_number ?? "Not provided"],["Application status",institution.application_status],["Workspace created",date(institution.created_at)],["Institution ID",institution.id]].map(([k,v])=><div key={k} className="rounded-xl border border-[#e9e4da] bg-white p-5"><p className="text-[10px] font-bold uppercase tracking-wider text-[#8c877d]">{k}</p><p className="mt-2 break-all text-sm font-semibold text-[#373831]">{v}</p></div>)}</div><p className="mt-5 text-xs text-[#858177]">Changes to legal identity and registration details should be submitted for Academy review. This workspace does not allow unverified edits to legal records.</p></>;
  } else if (view === "staff" || view === "students") {
    const subset = members.filter(m => view === "students" ? m.member_role === "student" : m.member_role !== "student");
    section = <><SectionTitle eyebrow="People directory" title={view === "students" ? "Student register" : "Staff & instructor directory"} description="Institution-linked accounts and their assigned institution roles. Membership access is scoped to this organisation."/>
      {view === "staff" && (membership?.member_role === "owner" || membership?.member_role === "admin") ? <InstitutionInvitationManager institutionId={institutionId} canInviteAdmin={membership.member_role === "owner"}/> : null}
      {view === "students" && membership && hasInstitutionPermission(activeRole, "students.link") ? <><InstitutionBulkStudentImport institutionId={institutionId}/><InstitutionMemberLinker kind="student" institutionId={institutionId}/></> : null}
      <InstitutionMemberDirectory scope={view === "students" ? "students" : "staff"} rows={subset.map(m=>{const p=profileMap[m.profile_id];return {name:p?.full_name ?? "Pending profile",email:p?.email ?? "",role:m.member_role,status:m.status,joined:date(m.created_at)}})}/>
      <p className="mt-4 text-xs text-[#858177]">Institution access is activated only after a verified invitation is accepted. The owner alone can assign administrator privileges.</p></>;
  } else if (view === "courses") {
    section = <><SectionTitle eyebrow="Academic catalogue" title="Institution courses" description="Courses explicitly linked to this institution. Instructor-owned marketplace courses remain separate unless assigned to the institution."/><div className="mb-4 flex justify-end"><InstitutionCsvExport filename="institution-courses" headers={["Course","Status","Price KES","Instructor profile ID","Created"]} rows={courses.map(c=>[c.title,c.status,c.price_kes,c.instructor_id,date(c.created_at)])}/></div><Table headers={["Course","Status","Price","Instructor profile","Created"]} rows={courses.map(c=>[c.title,c.status,money(c.price_kes),(profileMap[c.instructor_id]?.full_name ?? String(c.instructor_id).slice(0,8)+"…"),date(c.created_at)])}/></>;
  } else if (view === "enrolments") {
    section = <><SectionTitle eyebrow="Learner operations" title="Enrolment register" description="Monitor enrolments attached to institution-managed courses."/><div className="mb-4 flex justify-end"><InstitutionCsvExport filename="institution-enrolments" headers={["Enrolment ID","Learner profile ID","Course ID","Status","Enrolled"]} rows={enrolments.map(e=>[e.id,e.student_id,e.course_id,e.status,date(e.enrolled_at)])}/></div><Table headers={["Enrolment","Learner ID","Course ID","Status","Enrolled"]} rows={enrolments.map(e=>[String(e.id).slice(0,8)+"…",profileMap[e.student_id]?.full_name ?? String(e.student_id).slice(0,8)+"…",courses.find(course=>course.id===e.course_id)?.title ?? String(e.course_id).slice(0,8)+"…",e.status,date(e.enrolled_at)])}/></>;
  } else if (view === "finance") {
    section = <><SectionTitle eyebrow="Institution account" title="Finance & billing" description="Founder-configured onboarding charges, monthly or annual platform fees, and optional service charges are invoiced transparently. Fees are not hardcoded in the institution portal."/><div className="mb-6 grid gap-4 sm:grid-cols-3"><Stat label="Outstanding" value={money(outstanding)} note="Issued, partially paid and overdue invoices"/><Stat label="Billing cycle" value={institution.billing_cycle ?? "Unset"} note="Selected platform subscription cycle"/><Stat label="Billing status" value={institution.billing_status ?? "Not configured"} note="Current institution account standing"/></div><div className="mb-3 flex justify-end"><InstitutionCsvExport filename="institution-invoices" headers={["Invoice number","Status","Total KES","Due date","Issued"]} rows={invoices.map(i=>[i.invoice_number,i.status,i.total_kes,date(i.due_at),date(i.created_at)])}/></div><div className="space-y-3">{invoices.map(i=><div key={i.id} className="rounded-xl border border-[#e9e4da] bg-white p-4"><div className="flex flex-wrap justify-between gap-3 text-xs"><b>{i.invoice_number}</b><span className="capitalize">{i.status}</span></div><p className="mt-2 text-sm font-bold">{money(i.total_kes)}</p><p className="mt-1 text-[10px] text-[#898377]">Due {date(i.due_at)} · Issued {date(i.created_at)}</p><InstitutionInvoiceCheckout invoiceId={i.id} totalKes={Number(i.total_kes)} status={i.status}/></div>)}{!invoices.length&&<Empty title="No institution invoices" detail="Founder-issued subscription invoices will appear here." />}</div><div className="mt-5 rounded-xl border border-[#e8dfce] bg-[#fbf8f0] p-5"><p className="text-sm font-semibold text-[#373831]">How institution charges work</p><p className="mt-2 text-sm leading-6 text-[#77766f]">The Academy founder controls the onboarding fee, monthly and annual platform rates, and optional service charges. Each invoice stores a price snapshot, so later fee changes do not rewrite an existing invoice. Subscription payments are collected by the Academy through verified M-Pesa callbacks. Institution-owned course sales are settled directly to the institution merchant account.</p></div><InstitutionMerchantFinance institutionId={institutionId} canRegisterMerchant={membership?.member_role === "owner"} canReconcile={membership?.member_role === "owner" || membership?.member_role === "finance_manager"}/></>;
  } else if (view === "communications") {
    section = <><SectionTitle eyebrow="Institution communications" title="Announcements" description="Publish institution-scoped notices and notify the selected active members."/><InstitutionAnnouncements institutionId={institutionId} initialItems={announcements.map(a=>({id:String(a.id),title:String(a.title),body:String(a.body ?? ""),audience:String(a.audience),published_at:a.published_at ? String(a.published_at) : null,created_at:String(a.created_at)}))} canPublish={!!membership && hasInstitutionPermission(activeRole, "communications.manage")}/></>;
  } else if (view === "departments") {
    section = <><SectionTitle eyebrow="Organisation structure" title="Departments" description="Create and maintain institution-specific departments for academic divisions, faculties and administrative teams."/>{membership && hasInstitutionPermission(activeRole, "departments.read") ? <InstitutionDepartmentManager institutionId={institutionId}/> : <Empty title="Department access restricted" detail="Your institution role does not include department management access."/>}</>;
  } else if (view === "reports") {
    section = <><SectionTitle eyebrow="Institution intelligence" title="Reports" description="A live summary of the data currently linked to your institution."/><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Members" value={members.length} note="All institution memberships"/><Stat label="Courses" value={courses.length} note="Institution-linked courses"/><Stat label="Enrolments" value={enrolmentsResult.count ?? enrolments.length} note="Institution enrolment records"/><Stat label="Invoices" value={invoices.length} note="Billing documents"/></div><div className="mt-6 grid gap-5 xl:grid-cols-2"><section className="rounded-2xl border border-[#e9e4da] bg-white p-5"><div className="mb-4 flex items-center justify-between gap-3"><h2 className="text-sm font-semibold text-[#292a25]">Course activity</h2><InstitutionCsvExport filename="institution-course-report" headers={["Course","Status","Price KES","Created"]} rows={courses.map(c=>[c.title,c.status,c.price_kes,date(c.created_at)])}/></div><Table headers={["Course","Status","Price","Created"]} rows={courses.slice(0,10).map(c=>[c.title,c.status,money(c.price_kes),date(c.created_at)])}/></section><section className="rounded-2xl border border-[#e9e4da] bg-white p-5"><div className="mb-4 flex items-center justify-between gap-3"><h2 className="text-sm font-semibold text-[#292a25]">Enrolment activity</h2><InstitutionCsvExport filename="institution-enrolment-report" headers={["Enrolment ID","Learner ID","Course ID","Status","Enrolled"]} rows={enrolments.map(e=>[e.id,e.student_id,e.course_id,e.status,date(e.enrolled_at)])}/></div><Table headers={["Learner","Course","Status","Enrolled"]} rows={enrolments.slice(0,10).map(e=>[profileMap[e.student_id]?.full_name ?? String(e.student_id).slice(0,8)+"…",courses.find(course=>course.id===e.course_id)?.title ?? String(e.course_id).slice(0,8)+"…",e.status,date(e.enrolled_at)])}/></section></div></>;
  } else {
    section = <><SectionTitle eyebrow="Workspace controls" title="Institution settings" description="Manage your personal notification preferences, appearance and time zone. Institution access remains role-scoped."/><AccountPreferences portal="Institution portal"/><div className="rounded-2xl border border-[#e9e4da] bg-white p-6"><p className="font-semibold text-[#34352e]">Access is role-scoped</p><p className="mt-2 text-sm leading-6 text-[#77766f]">Institution owners and authorised staff can manage only the institution to which their active membership belongs. Academy-wide pricing, fee configuration and approval decisions remain under Founder control.</p><p className="mt-4 text-xs text-[#8c877d]">Signed in as {profile.email} · {membership?.member_role ?? "owner"}</p></div></>;
  }

  const sparkVerification = await getInstitutionSparkVerification(institutionId);
  return <InstitutionShell
    verification={sparkVerification}
    institutionId={institutionId}
    institutionName={institution.name}
    userName={profile.full_name || "Institution user"}
    userEmail={profile.email}
    activeRole={activeRole}
    currentView={view}
    visibleKeys={visibleNavigation.map(([key]) => key)}
    canSwitch={membershipRows.length > 1}
  >{section}</InstitutionShell>;
}