import Link from "next/link";
import { Sparkles } from "lucide-react";
import { getStudentData } from "@/lib/student/data";
import SparkAITutor from "@/components/student/SparkAITutor";

export default async function SparkAIPage() {
  const { db, profile } = await getStudentData();
  const { data: enrollments } = await db.from("enrollments")
    .select("course_id,status")
    .eq("student_id", profile.id)
    .in("status", ["active","completed"])
    .order("enrolled_at", { ascending: false });
  const courseIds = [...new Set((enrollments ?? []).map((item) => item.course_id))];
  const { data: courses } = courseIds.length
    ? await db.from("courses").select("id,title").in("id", courseIds).eq("status", "published")
    : { data: [] };
  const { data: policyRow } = await db.from("founder_configuration").select("config_value").eq("config_key", "spark_ai").maybeSingle();
  const aiPolicy = (policyRow?.config_value ?? {}) as Record<string, unknown>;
  const aiReady = process.env.SPARK_AI_ENABLED === "true"
    && aiPolicy.enabled === true
    && aiPolicy.emergencyStop !== true
    && aiPolicy.studentAccessEnabled === true
    && typeof aiPolicy.modelId === "string" && Boolean(aiPolicy.modelId.trim())
    && Boolean(process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN);
  return (
    <div className="space-y-6">
      <header className="overflow-hidden rounded-[26px] border border-[#d8c69e]/30 bg-[radial-gradient(ellipse_at_top_right,rgba(214,183,121,.22),transparent_48%),linear-gradient(135deg,#171914,#24241d)] p-6 text-white sm:p-8">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#d6b779]/30 bg-[#d6b779]/10 text-[#e7cc91]"><Sparkles size={22}/></div>
          <div><p className="text-[10px] font-extrabold uppercase tracking-[.22em] text-[#d6b779]">Spark Stack Academy · Learning intelligence</p><h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Spark AI Tutor</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-white/60">Ask questions about your enrolled courses. Spark AI searches the Academy&apos;s published lesson material and shows the sources used for each answer.</p></div>
        </div>
      </header>
      {(courses ?? []).length ? <SparkAITutor courses={courses ?? []} enabled={aiReady}/> : <section className="rounded-2xl border border-[#e9e4da] bg-white p-7 text-center"><Sparkles className="mx-auto text-[#98763b]" size={25}/><h3 className="mt-3 text-base font-semibold">No eligible course found</h3><p className="mx-auto mt-2 max-w-md text-xs leading-5 text-[#77736b]">Enrol in a published course to ask Spark AI questions grounded in its learning materials.</p><Link href="/student/courses" className="mt-5 inline-flex rounded-xl bg-[#1b1b18] px-4 py-3 text-xs font-semibold text-white">Explore courses</Link></section>}
      <p className="text-[10px] leading-5 text-[#8c877d]">Spark AI is a learning assistant, not an official grading or assessment authority. Answers may be incomplete; lesson sources are provided so you can verify the material.</p>
    </div>
  );
}
