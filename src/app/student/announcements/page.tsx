import { getStudentData } from "@/lib/student/data";
import { StudentPageHeader, EmptyState } from "@/components/student/student-shell";
export default async function AnnouncementsPage() {
  const { profile, db } = await getStudentData();
  const now = new Date().toISOString();
  const [{ data: globalItems, error }, { data: memberships }] = await Promise.all([
    db.from("announcements").select("id,title,body,published_at").is("institution_id", null)
      .in("audience", ["all", "students"]).not("published_at", "is", null)
      .lte("published_at", now).order("published_at", { ascending: false }),
    db.from("institution_members").select("institution_id").eq("profile_id", profile.id)
      .eq("member_role", "student").eq("status", "active"),
  ]);
  const institutionIds = [...new Set((memberships ?? []).map(item => item.institution_id))];
  const { data: institutionItems } = institutionIds.length ? await db.from("announcements")
    .select("id,title,body,published_at").in("institution_id", institutionIds)
    .in("audience", ["institution", "students"]).not("published_at", "is", null)
    .lte("published_at", now).order("published_at", { ascending: false }) : { data: [] };
  const items = [...(globalItems ?? []), ...(institutionItems ?? [])]
    .filter((item, index, all) => all.findIndex(candidate => candidate.id === item.id) === index)
    .sort((a, b) => new Date(b.published_at ?? 0).getTime() - new Date(a.published_at ?? 0).getTime());
  return <>
    <StudentPageHeader eyebrow="Academy updates" title="Announcements" description="Important notices from Spark Stack Academy and your institution."/>
    <div className="space-y-3">
      {error ? <p className="rounded-xl bg-amber-50 p-4 text-xs text-amber-800">Announcements are unavailable.</p>
        : !items.length ? <EmptyState title="You're all caught up" description="New Academy and institution announcements will appear here."/>
        : items.map(item => <article key={item.id} className="rounded-2xl border border-[#e9e4da] bg-white p-5">
          <p className="text-[10px] text-[#9b7a3e]">{item.published_at ? new Date(item.published_at).toLocaleDateString("en-KE") : "Academy update"}</p>
          <h2 className="mt-2 text-base font-semibold">{item.title}</h2>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#77736b]">{item.body}</p>
        </article>)}
    </div>
  </>;
}