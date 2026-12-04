import {
  Trophy, Star, Medal, Flame, BookOpenCheck, LockKeyhole, Crown,
  Sparkles, Target, Zap, ShieldCheck, Award,
} from "lucide-react";
import { getStudentData } from "@/lib/student/data";
import { StudentPageHeader, StudentPanel } from "@/components/student/student-shell";
import type { LucideIcon } from "lucide-react";

const LEVEL_XP = 250;
const BADGES: { name: string; detail: string; threshold: number; tier: string; icon: LucideIcon; color: string }[] = [
  { name: "First Spark", detail: "Earn your first 10 XP", threshold: 10, tier: "Common", icon: Sparkles, color: "slate" },
  { name: "Learning Rhythm", detail: "Reach 50 XP", threshold: 50, tier: "Bronze", icon: Flame, color: "amber" },
  { name: "Momentum Builder", detail: "Reach 250 XP", threshold: 250, tier: "Silver", icon: Zap, color: "sky" },
  { name: "Dedicated Scholar", detail: "Reach 1,000 XP", threshold: 1000, tier: "Gold", icon: Medal, color: "yellow" },
  { name: "Academy Luminary", detail: "Reach 2,500 XP", threshold: 2500, tier: "Epic", icon: Crown, color: "violet" },
  { name: "Master of Momentum", detail: "Reach 5,000 XP", threshold: 5000, tier: "Legendary", icon: Trophy, color: "rose" },
];

type RewardRow = { student_id: string; points: number | null; created_at: string };
type RankRow = { studentId: string; xp: number; events: number };

function rankRows(rows: RewardRow[], activeIds: Set<string>): RankRow[] {
  const totals = new Map<string, RankRow>();
  for (const row of rows) {
    if (!activeIds.has(row.student_id)) continue;
    const current = totals.get(row.student_id) ?? { studentId: row.student_id, xp: 0, events: 0 };
    current.xp += Number(row.points ?? 0);
    current.events += 1;
    totals.set(row.student_id, current);
  }
  return [...totals.values()].sort((a, b) => b.xp - a.xp || a.studentId.localeCompare(b.studentId));
}

function LearnerAlias(id: string, currentId: string) {
  return id === currentId ? "You" : `Learner ${id.slice(-4).toUpperCase()}`;
}

function BadgeCard({ badge, total }: { badge: (typeof BADGES)[number]; total: number }) {
  const unlocked = total >= badge.threshold;
  const Icon = badge.icon;
  const palettes: Record<string, string> = {
    slate: "border-slate-200 bg-slate-50 text-slate-600",
    amber: "border-amber-200 bg-amber-50 text-amber-700",
    sky: "border-sky-200 bg-sky-50 text-sky-700",
    yellow: "border-yellow-200 bg-yellow-50 text-yellow-700",
    violet: "border-violet-200 bg-violet-50 text-violet-700",
    rose: "border-rose-200 bg-rose-50 text-rose-700",
  };
  return <article key={badge.name} className={`relative overflow-hidden rounded-2xl border p-4 transition ${unlocked ? palettes[badge.color] : "border-[#e9e4da] bg-white opacity-65"}`}>
    <div className="flex items-start justify-between gap-3">
      <span className={`grid h-12 w-12 place-items-center rounded-2xl ${unlocked ? "bg-white/80 shadow-sm" : "bg-[#f2f0eb] text-[#aaa69b]"}`}>{unlocked ? <Icon size={22}/> : <LockKeyhole size={19}/>}</span>
      <span className="rounded-full border border-current/15 px-2.5 py-1 text-[9px] font-black uppercase tracking-[.14em]">{unlocked ? badge.tier : "Locked"}</span>
    </div>
    <h3 className="mt-4 text-sm font-bold text-[#25241f]">{badge.name}</h3>
    <p className="mt-1 text-[11px] text-[#77736b]">{badge.detail}</p>
    <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-black/5"><div className="h-full rounded-full bg-current transition-all" style={{ width: `${Math.min(100, (total / badge.threshold) * 100)}%` }}/></div>
    <p className="mt-2 text-[9px] font-bold uppercase tracking-wider text-[#8c867b]">{unlocked ? "Badge unlocked" : `${Math.max(0, badge.threshold - total).toLocaleString("en-KE")} XP remaining`}</p>
  </article>;
}

function Leaderboard({ title, subtitle, rows, currentId }: { title: string; subtitle: string; rows: RankRow[]; currentId: string }) {
  const top = rows.slice(0, 8);
  const currentRank = rows.findIndex((row) => row.studentId === currentId);
  const currentOutside = currentRank >= 8 ? rows[currentRank] : null;
  return <section className="overflow-hidden rounded-2xl border border-[#e8e2d7] bg-white">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eee9df] px-5 py-4">
      <div><h3 className="text-sm font-bold text-[#29271f]">{title}</h3><p className="mt-1 text-[10px] text-[#898378]">{subtitle}</p></div>
      <span className="rounded-full bg-[#f4efe4] px-3 py-1.5 text-[9px] font-black uppercase tracking-wider text-[#8b6a36]">Top learners</span>
    </div>
    {top.length ? <div className="divide-y divide-[#f0ece4]">
      {top.map((row, index) => <div key={row.studentId} className={`flex items-center gap-3 px-5 py-3 ${row.studentId === currentId ? "bg-[#fbf6e9]" : ""}`}>
        <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl text-xs font-black ${index === 0 ? "bg-[#f5e7bd] text-[#8c6726]" : index === 1 ? "bg-[#e8e9eb] text-[#60656d]" : index === 2 ? "bg-[#f0dfd2] text-[#8c5c3b]" : "bg-[#f5f3ee] text-[#817b70]"}`}>{index + 1}</span>
        <div className="min-w-0 flex-1"><p className="truncate text-xs font-bold text-[#353229]">{LearnerAlias(row.studentId, currentId)}{row.studentId === currentId ? <span className="ml-2 text-[9px] font-black uppercase tracking-wider text-[#9a783e]">Your rank</span> : null}</p><p className="mt-0.5 text-[9px] text-[#969086]">{Math.floor(row.xp / LEVEL_XP) + 1} · Level {Math.floor(row.xp / LEVEL_XP) + 1}</p></div>
        <strong className="text-xs tabular-nums text-[#8b6a36]">{row.xp.toLocaleString("en-KE")} XP</strong>
      </div>)}
      {currentOutside ? <div className="flex items-center gap-3 border-t-2 border-dashed border-[#e8e2d7] bg-[#fbf6e9] px-5 py-3"><span className="grid h-8 w-8 place-items-center rounded-xl bg-[#f0e5cb] text-xs font-black text-[#8c6726]">{currentRank + 1}</span><div className="flex-1"><p className="text-xs font-bold">You · current position</p><p className="text-[9px] text-[#969086]">Keep learning to climb the board</p></div><strong className="text-xs text-[#8b6a36]">{currentOutside.xp.toLocaleString("en-KE")} XP</strong></div> : null}
    </div> : <p className="px-5 py-8 text-center text-xs text-[#8a857a]">The leaderboard will appear as learners earn verified Academy XP.</p>}
    <p className="border-t border-[#eee9df] px-5 py-3 text-[9px] leading-4 text-[#999286]">Learners are shown with private aliases. Names, email addresses and profile photos are not published on this board.</p>
  </section>;
}

export default async function AchievementsPage() {
  const { db, profile } = await getStudentData();
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const [{ data: ownData, error }, { data: allRewards }, { data: activeProfiles }] = await Promise.all([
    db.from("student_reward_ledger").select("id,event_key,points,source_type,created_at").eq("student_id", profile.id).order("created_at", { ascending: false }).limit(100),
    db.from("student_reward_ledger").select("student_id,points,created_at").order("created_at", { ascending: false }).limit(10000),
    db.from("profiles").select("id").eq("role", "student").eq("account_status", "active").limit(10000),
  ]);
  const entries = ownData ?? [];
  const total = entries.reduce((sum, row) => sum + Number(row.points || 0), 0);
  const level = Math.floor(total / LEVEL_XP) + 1;
  const currentFloor = (level - 1) * LEVEL_XP;
  const nextLevel = level * LEVEL_XP;
  const progress = Math.min(100, Math.round(((total - currentFloor) / LEVEL_XP) * 100));
  const rewardRows = (allRewards ?? []) as RewardRow[];
  const activeIds = new Set((activeProfiles ?? []).map((row) => row.id));
  activeIds.add(profile.id);
  const allTimeRanks = rankRows(rewardRows, activeIds);
  const weeklyRanks = rankRows(rewardRows.filter((row) => row.created_at >= since), activeIds);
  const ownRank = allTimeRanks.findIndex((row) => row.studentId === profile.id) + 1;
  const weeklyRank = weeklyRanks.findIndex((row) => row.studentId === profile.id) + 1;
  const unlocked = BADGES.filter((badge) => total >= badge.threshold).length;
  const levelTitle = level >= 20 ? "Academy Legend" : level >= 10 ? "Master Scholar" : level >= 5 ? "Rising Scholar" : level >= 2 ? "Curious Learner" : "New Explorer";

  return <>
    <StudentPageHeader eyebrow="Recognition · Spark XP" title="Achievements & XP" description="Your learning journey, milestones and place in the Academy community."/>
    <section className="relative mb-5 overflow-hidden rounded-[26px] border border-[#39352a] bg-[#171914] p-6 text-white sm:p-8">
      <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-[#c7a66b]/10 blur-3xl"/>
      <div className="relative flex flex-wrap items-start justify-between gap-5">
        <div><p className="text-[9px] font-black uppercase tracking-[.24em] text-[#d9bd83]">Your learning identity</p><h2 className="mt-2 text-3xl font-semibold tracking-tight">{levelTitle}</h2><p className="mt-2 text-xs text-white/55">Every verified step moves you forward.</p></div>
        <div className="grid h-16 w-16 place-items-center rounded-2xl border border-[#d9bd83]/35 bg-[#d9bd83]/10 text-[#e7d09e]"><Trophy size={28}/></div>
      </div>
      <div className="relative mt-8 grid gap-5 sm:grid-cols-[1fr_auto] sm:items-end">
        <div><div className="flex items-end gap-3"><span className="text-5xl font-semibold tabular-nums">{level}</span><span className="pb-1 text-xs font-bold uppercase tracking-[.18em] text-[#d9bd83]">Level</span></div><p className="mt-1 text-[11px] text-white/55">{total.toLocaleString("en-KE")} total XP</p></div>
        <div className="sm:min-w-48"><p className="text-right text-[10px] text-white/55">{(nextLevel-total).toLocaleString("en-KE")} XP to Level {level+1}</p><p className="mt-1 text-right text-[9px] font-bold text-[#d9bd83]">{progress}% complete</p></div>
      </div>
      <div className="relative mt-3 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-[#967344] via-[#d2b477] to-[#f1dfb3]" style={{ width: progress + "%" }}/></div>
      <div className="relative mt-5 flex flex-wrap items-center justify-between gap-2 text-[9px] text-white/40"><span>{currentFloor.toLocaleString("en-KE")} XP · Current level</span><span>{nextLevel.toLocaleString("en-KE")} XP · Next level</span></div>
    </section>

    <div className="mb-7 grid gap-3 sm:grid-cols-3">
      <StudentPanel><div className="flex items-center justify-between"><span className="text-[9px] font-black uppercase tracking-wider text-[#8c867b]">Lifetime XP</span><Zap size={17} className="text-[#b08b4b]"/></div><p className="mt-3 text-2xl font-semibold tabular-nums">{total.toLocaleString("en-KE")}</p><p className="mt-1 text-[10px] text-[#77736b]">Verified learning points</p></StudentPanel>
      <StudentPanel><div className="flex items-center justify-between"><span className="text-[9px] font-black uppercase tracking-wider text-[#8c867b]">All-time rank</span><Medal size={17} className="text-[#b08b4b]"/></div><p className="mt-3 text-2xl font-semibold tabular-nums">{ownRank ? `#${ownRank}` : "—"}</p><p className="mt-1 text-[10px] text-[#77736b]">Among active learners</p></StudentPanel>
      <StudentPanel><div className="flex items-center justify-between"><span className="text-[9px] font-black uppercase tracking-wider text-[#8c867b]">Badges earned</span><Award size={17} className="text-[#b08b4b]"/></div><p className="mt-3 text-2xl font-semibold tabular-nums">{unlocked}<span className="ml-1 text-sm text-[#aaa398]">/ {BADGES.length}</span></p><p className="mt-1 text-[10px] text-[#77736b]">Milestones unlocked</p></StudentPanel>
    </div>

    <section className="mb-7">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><p className="text-[9px] font-black uppercase tracking-[.2em] text-[#9b7a3e]">Your collection</p><h2 className="mt-1 text-xl font-bold text-[#29271f]">Badge cabinet</h2><p className="mt-1 text-[10px] text-[#898378]">Earn XP through verified lessons, course completions and passed assessments.</p></div><span className="rounded-full border border-[#e7dfd0] bg-white px-3 py-1.5 text-[9px] font-bold text-[#8b6a36]">{unlocked} / {BADGES.length} unlocked</span></div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{BADGES.map((badge) => <BadgeCard key={badge.name} badge={badge} total={total}/>)}</div>
    </section>

    <section className="mb-7">
      <div className="mb-4"><p className="text-[9px] font-black uppercase tracking-[.2em] text-[#9b7a3e]">Academy community</p><h2 className="mt-1 text-xl font-bold text-[#29271f]">Learning leaderboard</h2><p className="mt-1 text-[10px] text-[#898378]">Rankings are calculated from verified XP events, not profile popularity.</p></div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Leaderboard title="All-time champions" subtitle="Total verified XP earned" rows={allTimeRanks} currentId={profile.id}/>
        <Leaderboard title="Weekly momentum" subtitle="XP earned in the last 7 days" rows={weeklyRanks} currentId={profile.id}/>
      </div>
      {weeklyRank > 0 ? <p className="mt-3 text-[10px] text-[#898378]">Your weekly position: <strong className="text-[#8b6a36]">#{weeklyRank}</strong>.</p> : null}
    </section>

    <section>
      <div className="mb-4"><p className="text-[9px] font-black uppercase tracking-[.2em] text-[#9b7a3e]">Your progress trail</p><h2 className="mt-1 text-xl font-bold text-[#29271f]">Recent XP activity</h2></div>
      {error ? <p className="rounded-xl bg-amber-50 p-4 text-xs text-amber-800">Reward history could not be loaded.</p> : !entries.length ? <p className="rounded-xl border border-dashed border-[#dcd6c9] bg-white p-6 text-center text-xs text-[#77736b]">Your verified XP activity will appear here as you complete eligible learning activities.</p> : <div className="overflow-hidden rounded-2xl border border-[#e9e4da] bg-white">{entries.map((row) => <div key={row.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-[#f0ece4] px-4 py-3 last:border-0"><div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#f5efe2] text-[#9b783e]"><ShieldCheck size={17}/></span><div><p className="text-xs font-semibold capitalize text-[#353229]">{row.event_key.split(":")[0].replaceAll("_", " ")}</p><p className="mt-1 text-[9px] text-[#969086]">{new Date(row.created_at).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" })}</p></div></div><strong className="text-xs tabular-nums text-[#8b6a36]">+{row.points} XP</strong></div>)}</div>}
    </section>
    <p className="mt-5 text-[9px] leading-5 text-[#969086]">XP is a learning recognition measure, not a grade, cash balance or guarantee of course completion. Rewards are issued only by verified Academy activity. Leaderboard aliases are private identifiers and do not reveal learner profile details.</p>
  </>;
}
