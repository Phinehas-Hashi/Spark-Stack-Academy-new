import { requireAcademyRole } from "@/lib/auth/require-user";
import { FounderSparkAIControlCentre } from "@/components/founder/FounderSparkAIControlCentre";

export const dynamic = "force-dynamic";

export default async function FounderSparkAIPage() {
  await requireAcademyRole(["founder"], "/admin-login");
  return <main className="space-y-6">
    <header>
      <p className="text-[10px] font-extrabold uppercase tracking-[.2em] text-[#9a7940]">Founder · Intelligence governance</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Spark AI Control Centre</h1>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-[#77736b]">The central authority for model access, AI budgets, learner usage limits and emergency suspension.</p>
    </header>
    <FounderSparkAIControlCentre />
  </main>;
}
