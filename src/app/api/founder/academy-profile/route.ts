import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type SocialLink = { label: string; url: string };
type AcademyProfile = {
  academyName: string; legalName: string; tagline: string; shortDescription: string;
  about: string; mission: string; vision: string; history: string;
  supportEmail: string; phone: string; website: string; physicalAddress: string; country: string;
  logoPath: string; sealPath: string; socialLinks: SocialLink[];
  visibility: Record<string, boolean>;
};

const defaults: AcademyProfile = {
  academyName: "Spark Stack Academy",
  legalName: "Spark Stack International Tech Firm",
  tagline: "Learn. Connect. Build. Work. Pay. Launch.",
  shortDescription: "A connected learning ecosystem for learners, educators and institutions.",
  about: "Spark Stack Academy brings learners, educators and institutions into one connected environment for skills development, teaching and measurable progress.",
  mission: "", vision: "", history: "", supportEmail: "", phone: "", website: "", physicalAddress: "",
  country: "Kenya", logoPath: "/brand/academy-mark.svg", sealPath: "/brand/academy-seal.svg",
  socialLinks: [],
  visibility: { about: true, mission: true, vision: true, history: false, supportEmail: true, phone: false, website: true, physicalAddress: false, socialLinks: true }
};

function fail(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  const status = message === "UNAUTHENTICATED" ? 401 : message === "FORBIDDEN" ? 403 : 500;
  return NextResponse.json({ error: status === 401 ? "Sign in with the Founder account." : status === 403 ? "Founder authorization is required." : "Academy profile service is temporarily unavailable." }, { status });
}
async function founder() { return requireAcademyUser(["founder"]); }
async function ensureRow(db: ReturnType<typeof createSupabaseAdminClient>) {
  const { error } = await db.from("academy_public_profile").upsert({ singleton: true }, { onConflict: "singleton", ignoreDuplicates: true });
  if (error) throw error;
}
function validUrl(value: string) {
  try { const parsed = new URL(value); return ["https:", "http:"].includes(parsed.protocol); } catch { return false; }
}
function validate(input: unknown): AcademyProfile | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const raw = input as Record<string, unknown>;
  const stringFields: (keyof Omit<AcademyProfile, "socialLinks" | "visibility">)[] = [
    "academyName", "legalName", "tagline", "shortDescription", "about", "mission", "vision", "history",
    "supportEmail", "phone", "website", "physicalAddress", "country", "logoPath", "sealPath"
  ];
  const limits: Record<string, number> = {
    academyName: 100, legalName: 140, tagline: 140, shortDescription: 300, about: 3000,
    mission: 1200, vision: 1200, history: 3000, supportEmail: 180, phone: 50,
    website: 220, physicalAddress: 300, country: 80, logoPath: 80, sealPath: 80
  };
  const result = { ...defaults, visibility: { ...defaults.visibility } } as AcademyProfile;
  for (const key of stringFields) {
    const value = raw[key];
    if (typeof value !== "string" || value.length > limits[key]) return null;
    result[key] = value.trim();
  }
  if (!result.academyName || !result.legalName || !result.shortDescription) return null;
  if (result.supportEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result.supportEmail)) return null;
  if (result.website && !validUrl(result.website)) return null;
  if (!["/brand/academy-mark.svg"].includes(result.logoPath) || !["/brand/academy-seal.svg"].includes(result.sealPath)) return null;
  if (!Array.isArray(raw.socialLinks) || raw.socialLinks.length > 8) return null;
  const links: SocialLink[] = [];
  for (const item of raw.socialLinks) {
    if (!item || typeof item !== "object") return null;
    const link = item as Record<string, unknown>;
    if (typeof link.label !== "string" || typeof link.url !== "string" || link.label.trim().length < 2 || link.label.length > 40 || !validUrl(link.url)) return null;
    links.push({ label: link.label.trim(), url: link.url.trim() });
  }
  if (!raw.visibility || typeof raw.visibility !== "object" || Array.isArray(raw.visibility)) return null;
  for (const key of Object.keys(defaults.visibility)) {
    const value = (raw.visibility as Record<string, unknown>)[key];
    if (typeof value !== "boolean") return null;
    result.visibility[key] = value;
  }
  result.socialLinks = links;
  return result;
}
async function recordAudit(db: ReturnType<typeof createSupabaseAdminClient>, actor: string, action: string, metadata: Record<string, unknown>) {
  const { error } = await db.from("audit_logs").insert({ actor_profile_id: actor, action, resource_type: "academy_public_profile", resource_id: "singleton", metadata });
  if (error) throw error;
}
export async function GET() {
  try {
    await founder();
    const db = createSupabaseAdminClient();
    await ensureRow(db);
    const { data, error } = await db.from("academy_public_profile").select("draft_profile,published_profile,published_at,updated_at").eq("singleton", true).single();
    if (error) throw error;
    return NextResponse.json({ draft: { ...defaults, ...(data.draft_profile as Partial<AcademyProfile>) }, published: data.published_profile, publishedAt: data.published_at, updatedAt: data.updated_at });
  } catch (error) { return fail(error); }
}
export async function PATCH(request: Request) {
  try {
    const { profile } = await founder();
    const body = await request.json() as { draft?: unknown };
    const draft = validate(body.draft);
    if (!draft) return NextResponse.json({ error: "Check the required fields, allowed brand assets, links and field limits." }, { status: 400 });
    const db = createSupabaseAdminClient();
    await ensureRow(db);
    const { error } = await db.from("academy_public_profile").update({ draft_profile: draft, updated_by: profile.id, updated_at: new Date().toISOString() }).eq("singleton", true);
    if (error) throw error;
    await recordAudit(db, profile.id, "academy_public_profile_draft_saved", { academyName: draft.academyName });
    return NextResponse.json({ success: true, message: "Academy profile draft saved. The public profile has not changed." });
  } catch (error) { return fail(error); }
}
export async function POST(request: Request) {
  try {
    const { profile } = await founder();
    const body = await request.json() as { action?: string };
    if (body.action !== "publish") return NextResponse.json({ error: "Unsupported Academy profile action." }, { status: 400 });
    const db = createSupabaseAdminClient();
    await ensureRow(db);
    const { data, error: readError } = await db.from("academy_public_profile").select("draft_profile").eq("singleton", true).single();
    if (readError) throw readError;
    const draft = validate(data.draft_profile);
    if (!draft) return NextResponse.json({ error: "The draft is incomplete or invalid. Save a valid draft before publishing." }, { status: 400 });
    const { error } = await db.from("academy_public_profile").update({ published_profile: draft, published_at: new Date().toISOString(), updated_by: profile.id, updated_at: new Date().toISOString() }).eq("singleton", true);
    if (error) throw error;
    await recordAudit(db, profile.id, "academy_public_profile_published", { academyName: draft.academyName });
    return NextResponse.json({ success: true, message: "Academy profile published." });
  } catch (error) { return fail(error); }
}
