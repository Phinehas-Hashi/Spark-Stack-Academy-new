import "./achievements.css";
import { Trophy, Medal, Flame, LockKeyhole, Crown, Sparkles, Zap, ShieldCheck, Award, BookOpen, GraduationCap, Target, Star, Rocket, Gem, CalendarCheck, Brain, BadgeCheck, Compass, Layers, Clock3, CheckCircle2, Lightbulb } from "lucide-react";
import { getStudentData } from "@/lib/student/data";
import { StudentPageHeader, StudentPanel } from "@/components/student/student-shell";
import { StreakBoundaryRefresh } from "@/components/student/StreakBoundaryRefresh";
import type { LucideIcon } from "lucide-react";

type RewardRow = { id: string; student_id?: string; event_key: string; points: number | null; source_type: string | null; created_at: string };
type RankRow = { studentId: string; xp: number; events: number };

function xpForLevel(level: number) {
  if (level <= 1) return 0;
  if (level <= 20) return (level - 1) * 250;
  const steps = level - 21;
  return 5000 + steps * 300 + steps * steps * 10;
}
function levelForXP(xp: number) {
  let low = 1, high = 10000;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (xpForLevel(mid) <= xp) low = mid;
    else high = mid - 1;
  }
  return low;
}
function rankTitle(level: number) {
  if (level >= 100) return "Academy Legend";
  if (level >= 81) return "Elite Scholar";
  if (level >= 66) return "Master";
  if (level >= 51) return "Innovator";
  if (level >= 41) return "Expert";
  if (level >= 31) return "Specialist";
  if (level >= 21) return "Achiever";
  if (level >= 11) return "Builder";
  if (level >= 6) return "Apprentice";
  return "Explorer";
}
function learningDayKey(value: string | Date) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date(value));
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "0";
  const shifted = new Date(Date.UTC(Number(part("year")), Number(part("month")) - 1, Number(part("day")), Number(part("hour"))) - 5 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
}
function shiftDay(day: string, amount: number) {
  const date = new Date(day + "T00:00:00.000Z");
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}
function longestStreak(days: Set<string>) {
  const sorted = [...days].sort();
  let best = 0, run = 0, previous = "";
  for (const day of sorted) {
    run = previous && shiftDay(previous, 1) === day ? run + 1 : 1;
    best = Math.max(best, run);
    previous = day;
  }
  return best;
}
function getStreak(rows: RewardRow[], now: Date) {
  const qualifying = new Set(["lesson", "quiz", "assignment", "course"]);
  const days = new Set(rows.filter((row) => qualifying.has(row.source_type ?? "") && Number(row.points ?? 0) > 0).map((row) => learningDayKey(row.created_at)));
  const today = learningDayKey(now);
  const yesterday = shiftDay(today, -1);
  const anchor = days.has(today) ? today : days.has(yesterday) ? yesterday : null;
  if (!anchor) return { current: 0, best: longestStreak(days), activeToday: false };
  let current = 0, cursor = anchor;
  while (days.has(cursor)) { current += 1; cursor = shiftDay(cursor, -1); }
  return { current, best: longestStreak(days), activeToday: days.has(today) };
}
function rankRows(rows: RewardRow[], activeIds: Set<string>): RankRow[] {
  const totals = new Map<string, RankRow>();
  for (const row of rows) {
    const id = row.student_id;
    if (!id || !activeIds.has(id)) continue;
    const current = totals.get(id) ?? { studentId: id, xp: 0, events: 0 };
    current.xp += Number(row.points ?? 0);
    current.events += 1;
    totals.set(id, current);
  }
  return [...totals.values()].sort((a, b) => b.xp - a.xp || a.studentId.localeCompare(b.studentId));
}
function LearnerAlias(id: string, currentId: string) { return id === currentId ? "You" : "Learner " + id.slice(-4).toUpperCase(); }

type BadgeDef = { name: string; detail: string; tier: string; icon: LucideIcon; tone: string; metric: "xp" | "lesson" | "quiz" | "course" | "streak"; target: number };
const BADGES: BadgeDef[] = [
  { name: "First Spark", detail: "Earn your first 10 XP.", tier: "Common", icon: Sparkles, tone: "slate", metric: "xp", target: 10 },
  { name: "Learning Starter", detail: "Earn 100 XP.", tier: "Common", icon: BookOpen, tone: "slate", metric: "xp", target: 100 },
  { name: "Momentum Builder", detail: "Earn 500 XP.", tier: "Bronze", icon: Zap, tone: "bronze", metric: "xp", target: 500 },
  { name: "Dedicated Scholar", detail: "Earn 1,000 XP.", tier: "Silver", icon: Medal, tone: "silver", metric: "xp", target: 1000 },
  { name: "Academy Luminary", detail: "Earn 2,500 XP.", tier: "Gold", icon: Crown, tone: "gold", metric: "xp", target: 2500 },
  { name: "Master of Momentum", detail: "Earn 5,000 XP.", tier: "Epic", icon: Trophy, tone: "epic", metric: "xp", target: 5000 },
  { name: "Five-Figure Scholar", detail: "Earn 10,000 XP.", tier: "Epic", icon: Gem, tone: "epic", metric: "xp", target: 10000 },
  { name: "XP Vanguard", detail: "Earn 25,000 XP.", tier: "Legendary", icon: Rocket, tone: "legendary", metric: "xp", target: 25000 },
  { name: "Century Club", detail: "Earn 50,000 XP.", tier: "Legendary", icon: Star, tone: "legendary", metric: "xp", target: 50000 },
  { name: "Lesson One", detail: "Complete your first lesson.", tier: "Common", icon: BookOpen, tone: "slate", metric: "lesson", target: 1 },
  { name: "Lesson Explorer", detail: "Complete 5 lessons.", tier: "Bronze", icon: Compass, tone: "bronze", metric: "lesson", target: 5 },
  { name: "Lesson Regular", detail: "Complete 25 lessons.", tier: "Silver", icon: Layers, tone: "silver", metric: "lesson", target: 25 },
  { name: "Learning Architect", detail: "Complete 100 lessons.", tier: "Gold", icon: GraduationCap, tone: "gold", metric: "lesson", target: 100 },
  { name: "Quiz Initiate", detail: "Pass your first quiz.", tier: "Common", icon: Brain, tone: "slate", metric: "quiz", target: 1 },
  { name: "Assessment Ace", detail: "Pass 10 quizzes.", tier: "Silver", icon: Target, tone: "silver", metric: "quiz", target: 10 },
  { name: "Exam Specialist", detail: "Pass 30 quizzes.", tier: "Gold", icon: BadgeCheck, tone: "gold", metric: "quiz", target: 30 },
  { name: "Course Finisher", detail: "Complete your first course.", tier: "Bronze", icon: CheckCircle2, tone: "bronze", metric: "course", target: 1 },
  { name: "Course Collector", detail: "Complete 3 courses.", tier: "Silver", icon: Award, tone: "silver", metric: "course", target: 3 },
  { name: "Pathway Champion", detail: "Complete 5 courses.", tier: "Gold", icon: Trophy, tone: "gold", metric: "course", target: 5 },
  { name: "Three-Day Rhythm", detail: "Learn on 3 consecutive learning days.", tier: "Bronze", icon: Flame, tone: "bronze", metric: "streak", target: 3 },
  { name: "Seven-Day Streak", detail: "Learn on 7 consecutive learning days.", tier: "Silver", icon: CalendarCheck, tone: "silver", metric: "streak", target: 7 },
  { name: "Fortnight Focus", detail: "Maintain a 14-day learning streak.", tier: "Gold", icon: Flame, tone: "gold", metric: "streak", target: 14 },
  { name: "Thirty-Day Discipline", detail: "Maintain a 30-day learning streak.", tier: "Epic", icon: Clock3, tone: "epic", metric: "streak", target: 30 },
  { name: "Century Streak", detail: "Maintain a 100-day learning streak.", tier: "Legendary", icon: Crown, tone: "legendary", metric: "streak", target: 100 },
  { name: "Curious Mind", detail: "Earn 2,000 XP.", tier: "Epic", icon: Lightbulb, tone: "epic", metric: "xp", target: 2000 },
  { name: "Academy Guardian", detail: "Reach Level 50.", tier: "Legendary", icon: ShieldCheck, tone: "legendary", metric: "xp", target: xpForLevel(50) },
];

function BadgeCard({ badge, value }: { badge: BadgeDef; value: number }) {
  const unlocked = value >= badge.target;
  const Icon = badge.icon;
  const pct = Math.min(100, Math.round((value / badge.target) * 100));
  return <article className={"achievement-badge achievement-badge--" + badge.tone + " " + (unlocked ? "is-unlocked" : "is-locked")}>
    <div className="flex items-start justify-between gap-3"><span className="achievement-badge__medallion">{unlocked ? <Icon size={23}/> : <LockKeyhole size={19}/>}</span><span className="achievement-badge__tier">{unlocked ? badge.tier : "Locked"}</span></div>
    <h3 className="mt-4 text-sm font-bold text-[#25241f]">{badge.name}</h3>
    <p className="mt-1 min-h-9 text-[11px] leading-5 text-[#77736b]">{badge.detail}</p>
    <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-black/5"><div className="achievement-badge__progress" style={{ width: pct + "%" }}/></div>
    <p className="mt-2 text-[9px] font-bold uppercase tracking-wider text-[#8c867b]">{unlocked ? "Unlocked" : (badge.target - value).toLocaleString("en-KE") + " to go"}</p>
  </article>;
}
function Leaderboard({ title, subtitle, rows, currentId }: { title: string; subtitle: string; rows: RankRow[]; currentId: string }) {
  const top = rows.slice(0, 8);
  const currentRank = rows.findIndex((row) => row.studentId === currentId);
  const currentOutside = currentRank >= 8 ? rows[currentRank] : null;
  return <section className="overflow-hidden rounded-2xl border border-[#e8e2d7] bg-white">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eee9df] px-5 py-4"><div><h3 className="text-sm font-bold text-[#29271f]">{title}</h3><p className="mt-1 text-[10px] text-[#898378]">{subtitle}</p></div><span className="rounded-full bg-[#f4efe4] px-3 py-1.5 text-[9px] font-black uppercase tracking-wider text-[#8b6a36]">Top learners</span></div>
    {top.length ? <div className="divide-y divide-[#f0ece4]">{top.map((row,index)=><div key={row.studentId} className={"flex items-center gap-3 px-5 py-3 " + (row.studentId===currentId?"bg-[#fbf6e9]":"")}><span className={"grid h-8 w-8 shrink-0 place-items-center rounded-xl text-xs font-black " + (index===0?"bg-[#f5e7bd] text-[#8c6726]":index===1?"bg-[#e8e9eb] text-[#60656d]":index===2?"bg-[#f0dfd2] text-[#8c5c3b]":"bg-[#f5f3ee] text-[#817b70]")}>{index+1}</span><div className="min-w-0 flex-1"><p className="truncate text-xs font-bold text-[#353229]">{LearnerAlias(row.studentId,currentId)}{row.studentId===currentId?<span className="ml-2 text-[9px] font-black uppercase tracking-wider text-[#9a783e]">Your rank</span>:null}</p><p className="mt-0.5 text-[9px] text-[#969086]">Level {levelForXP(row.xp)} · {rankTitle(levelForXP(row.xp))}</p></div><strong className="text-xs tabular-nums text-[#8b6a36]">{row.xp.toLocaleString("en-KE")} XP</strong></div>)}{currentOutside?<div className="flex items-center gap-3 border-t-2 border-dashed border-[#e8e2d7] bg-[#fbf6e9] px-5 py-3"><span className="grid h-8 w-8 place-items-center rounded-xl bg-[#f0e5cb] text-xs font-black text-[#8c6726]">{currentRank+1}</span><div className="flex-1"><p className="text-xs font-bold">You · current position</p><p className="text-[9px] text-[#969086]">Keep learning to climb the board</p></div><strong className="text-xs text-[#8b6a36]">{currentOutside.xp.toLocaleString("en-KE")} XP</strong></div>:null}</div>:<p className="px-5 py-8 text-center text-xs text-[#8a857a]">The leaderboard will appear as learners earn verified Academy XP.</p>}
    <p className="border-t border-[#eee9df] px-5 py-3 text-[9px] leading-4 text-[#999286]">Learners are shown with private aliases. Names, email addresses and profile photos are not published on this board.</p>
  </section>;
}
async function loadAllRewards(db: Awaited<ReturnType<typeof getStudentData>>["db"], studentId: string) {
  const rows: RewardRow[] = [];
  const pageSize = 1000;
  for (let from = 0; from < 100000; from += pageSize) {
    const { data, error } = await db.from("student_reward_ledger").select("id,event_key,points,source_type,created_at").eq("student_id", studentId).order("created_at", { ascending: false }).range(from, from + pageSize - 1);
    if (error) return { rows: [], error };
    const batch = (data ?? []) as RewardRow[];
    rows.push(...batch);
    if (batch.length < pageSize) break;
  }
  return { rows, error: null };
}
export default async function AchievementsPage() {
  const { db, profile } = await getStudentData();
  const now = new Date();
  const since = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const [{ rows: entries, error }, { data: allRewards }, { data: activeProfiles }] = await Promise.all([
    loadAllRewards(db, profile.id),
    db.from("student_reward_ledger").select("student_id,points,created_at").order("created_at", { ascending: false }).limit(10000),
    db.from("profiles").select("id").eq("role", "student").eq("account_status", "active").limit(10000),
  ]);
  const total = entries.reduce((sum, row) => sum + Number(row.points || 0), 0);
  const level = levelForXP(total);
  const currentFloor = xpForLevel(level);
  const nextLevel = xpForLevel(level + 1);
  const progress = nextLevel > currentFloor ? Math.min(100, Math.round(((total - currentFloor) / (nextLevel - currentFloor)) * 100)) : 100;
  const lessonCount = entries.filter((row) => row.source_type === "lesson").length;
  const quizCount = entries.filter((row) => row.source_type === "quiz").length;
  const courseCount = entries.filter((row) => row.source_type === "course").length;
  const streak = getStreak(entries, now);
  const badgeValues: Record<BadgeDef["metric"], number> = { xp: total, lesson: lessonCount, quiz: quizCount, course: courseCount, streak: Math.max(streak.current, streak.best) };
  const unlocked = BADGES.filter((badge) => badgeValues[badge.metric] >= badge.target).length;
  const rewardRows = (allRewards ?? []) as RewardRow[];
  const activeIds = new Set((activeProfiles ?? []).map((row) => row.id));
  activeIds.add(profile.id);
  const allTimeRanks = rankRows(rewardRows, activeIds);
  const weeklyRanks = rankRows(rewardRows.filter((row) => row.created_at >= since), activeIds);
  const ownRank = allTimeRanks.findIndex((row) => row.studentId === profile.id) + 1;
  const weeklyRank = weeklyRanks.findIndex((row) => row.studentId === profile.id) + 1;

  return <>
    <StreakBoundaryRefresh/>
    <StudentPageHeader eyebrow="Recognition · Spark XP" title="Achievements & XP" description="A living record of your learning discipline, skills milestones and Academy progress."/>
    <section className="achievement-hero relative mb-5 overflow-hidden rounded-[26px] border border-[#39352a] bg-[#171914] p-6 text-white sm:p-8">
      <div className="achievement-hero__orbit" aria-hidden="true"/><div className="achievement-hero__glow" aria-hidden="true"/>
      <div className="relative flex flex-wrap items-start justify-between gap-5"><div><p className="text-[9px] font-black uppercase tracking-[.24em] text-[#d9bd83]">Your learner identity</p><h2 className="mt-2 text-3xl font-semibold tracking-tight">{rankTitle(level)}</h2><p className="mt-2 text-xs text-white/55">Your verified learning activity builds a record that grows with you.</p></div><div className="achievement-hero__crest"><Crown size={29}/></div></div>
      <div className="relative mt-8 grid gap-5 sm:grid-cols-[1fr_auto] sm:items-end"><div><div className="flex items-end gap-3"><span className="text-5xl font-semibold tabular-nums">{level}</span><span className="pb-1 text-xs font-bold uppercase tracking-[.18em] text-[#d9bd83]">Level</span></div><p className="mt-1 text-[11px] text-white/55">{total.toLocaleString("en-KE")} total XP</p></div><div className="sm:min-w-52"><p className="text-right text-[10px] text-white/55">{(nextLevel-total).toLocaleString("en-KE")} XP to Level {level+1}</p><p className="mt-1 text-right text-[9px] font-bold text-[#d9bd83]">{progress}% complete</p></div></div>
      <div className="achievement-level-track relative mt-3 h-2 overflow-hidden rounded-full bg-white/10"><span style={{width:progress+"%"}}/></div>
      <div className="relative mt-5 flex flex-wrap items-center justify-between gap-2 text-[9px] text-white/40"><span>{currentFloor.toLocaleString("en-KE")} XP · Current level</span><span>{nextLevel.toLocaleString("en-KE")} XP · Next level</span></div>
    </section>
    <section className="achievement-streak mb-6 grid gap-4 rounded-2xl border border-[#e7dfd0] bg-white p-5 sm:grid-cols-[auto_1fr_auto] sm:items-center sm:p-6">
      <div className="achievement-streak__flame"><Flame size={28}/></div>
      <div><p className="text-[9px] font-black uppercase tracking-[.2em] text-[#987638]">Your daily rhythm · East Africa Time</p><div className="mt-1 flex flex-wrap items-baseline gap-2"><strong className="text-3xl tabular-nums text-[#282820]">{streak.current}</strong><span className="text-sm font-semibold text-[#514f47]">day streak</span><span className="text-[10px] text-[#8a857a]">Personal best: {streak.best} days</span></div><p className="mt-2 text-[11px] leading-5 text-[#77736b]">{streak.activeToday ? "Today's learning activity is recorded. Keep your momentum going." : streak.current ? "Your streak is alive. Complete a qualifying learning activity before the next learning-day boundary." : "Your next streak starts when you complete a verified learning activity."}</p></div>
      <div className="rounded-xl bg-[#f7f3e9] px-4 py-3 text-center"><p className="text-[9px] font-bold uppercase tracking-wider text-[#8b6a36]">Daily reset</p><p className="mt-1 text-lg font-semibold tabular-nums text-[#343128]">5:00 AM</p><p className="text-[9px] text-[#8a857a]">Africa/Nairobi</p></div>
    </section>
    <div className="mb-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <StudentPanel><div className="flex items-center justify-between"><span className="text-[9px] font-black uppercase tracking-wider text-[#8c867b]">Lifetime XP</span><Zap size={17} className="text-[#b08b4b]"/></div><p className="mt-3 text-2xl font-semibold tabular-nums">{total.toLocaleString("en-KE")}</p><p className="mt-1 text-[10px] text-[#77736b]">Verified learning points</p></StudentPanel>
      <StudentPanel><div className="flex items-center justify-between"><span className="text-[9px] font-black uppercase tracking-wider text-[#8c867b]">All-time rank</span><Medal size={17} className="text-[#b08b4b]"/></div><p className="mt-3 text-2xl font-semibold tabular-nums">{ownRank ? "#"+ownRank : "—"}</p><p className="mt-1 text-[10px] text-[#77736b]">Among active learners</p></StudentPanel>
      <StudentPanel><div className="flex items-center justify-between"><span className="text-[9px] font-black uppercase tracking-wider text-[#8c867b]">Badges earned</span><Award size={17} className="text-[#b08b4b]"/></div><p className="mt-3 text-2xl font-semibold tabular-nums">{unlocked}<span className="ml-1 text-sm text-[#aaa398]">/ {BADGES.length}</span></p><p className="mt-1 text-[10px] text-[#77736b]">Milestones unlocked</p></StudentPanel>
      <StudentPanel><div className="flex items-center justify-between"><span className="text-[9px] font-black uppercase tracking-wider text-[#8c867b]">Weekly rank</span><Star size={17} className="text-[#b08b4b]"/></div><p className="mt-3 text-2xl font-semibold tabular-nums">{weeklyRank ? "#"+weeklyRank : "—"}</p><p className="mt-1 text-[10px] text-[#77736b]">Last 7 days</p></StudentPanel>
    </div>
    <section className="mb-7"><div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><p className="text-[9px] font-black uppercase tracking-[.2em] text-[#9b7a3e]">Your collection</p><h2 className="mt-1 text-xl font-bold text-[#29271f]">Achievement vault</h2><p className="mt-1 text-[10px] text-[#898378]">Unlock achievements through XP, lessons, passed quizzes, completed courses and consistent learning.</p></div><span className="rounded-full border border-[#e7dfd0] bg-white px-3 py-1.5 text-[9px] font-bold text-[#8b6a36]">{unlocked} / {BADGES.length} unlocked</span></div><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{BADGES.map((badge)=><BadgeCard key={badge.name} badge={badge} value={badgeValues[badge.metric]}/>)}</div></section>
    <section className="mb-7"><div className="mb-4"><p className="text-[9px] font-black uppercase tracking-[.2em] text-[#9b7a3e]">Academy community</p><h2 className="mt-1 text-xl font-bold text-[#29271f]">Learning leaderboard</h2><p className="mt-1 text-[10px] text-[#898378]">Rankings are calculated from verified XP events. Learners appear under private aliases.</p></div><div className="grid gap-4 lg:grid-cols-2"><Leaderboard title="All-time champions" subtitle="Total verified XP earned" rows={allTimeRanks} currentId={profile.id}/><Leaderboard title="Weekly momentum" subtitle="XP earned in the last 7 days" rows={weeklyRanks} currentId={profile.id}/></div></section>
    <section><div className="mb-4"><p className="text-[9px] font-black uppercase tracking-[.2em] text-[#9b7a3e]">Your progress trail</p><h2 className="mt-1 text-xl font-bold text-[#29271f]">Recent XP activity</h2></div>{error?<p className="rounded-xl bg-amber-50 p-4 text-xs text-amber-800">Reward history could not be loaded. Your account has not been changed.</p>:!entries.length?<p className="rounded-xl border border-dashed border-[#dcd6c9] bg-white p-6 text-center text-xs text-[#77736b]">Your verified XP activity will appear here as you complete eligible learning activities.</p>:<div className="overflow-hidden rounded-2xl border border-[#e9e4da] bg-white">{entries.slice(0,30).map((row)=><div key={row.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-[#f0ece4] px-4 py-3 last:border-0"><div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#f5efe2] text-[#9b783e]"><ShieldCheck size={17}/></span><div><p className="text-xs font-semibold capitalize text-[#353229]">{row.event_key.split(":")[0].replaceAll("_"," ")}</p><p className="mt-1 text-[9px] text-[#969086]">{new Date(row.created_at).toLocaleDateString("en-KE",{day:"numeric",month:"short",year:"numeric"})}</p></div></div><strong className="text-xs tabular-nums text-[#8b6a36]">+{row.points} XP</strong></div>)}</div>}</section>
    <p className="mt-5 text-[9px] leading-5 text-[#969086]">XP is a learning recognition measure, not a grade, cash balance or guarantee of course completion. Streaks are based on qualifying verified learning events, not sign-ins. Learning days run from 5:00 AM to 4:59 AM East Africa Time.</p>
  </>;
}
