import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = createSupabaseAdminClient();
    const { data, error } = await db.from("academy_public_profile").select("published_profile,published_at").eq("singleton", true).maybeSingle();
    if (error) throw error;
    if (!data?.published_profile) return NextResponse.json({ profile: null, publishedAt: null }, { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } });
    return NextResponse.json({ profile: data.published_profile, publishedAt: data.published_at }, { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } });
  } catch {
    return NextResponse.json({ error: "Public Academy profile is temporarily unavailable." }, { status: 503 });
  }
}
