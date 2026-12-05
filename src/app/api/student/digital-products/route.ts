import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireAcademyUser(["student"]);
    const slug = new URL(request.url).searchParams.get("slug");
    const db = createSupabaseAdminClient();
    const query = db.from("digital_products")
      .select("id,title,slug,description,category,price_kes,currency,file_mime_type,file_size_bytes,published_at")
      .eq("status", "published");
    if (slug) {
      const { data, error } = await query.eq("slug", slug).maybeSingle();
      if (error) throw error;
      if (!data) return NextResponse.json({ error: "This digital resource is unavailable." }, { status: 404 });
      return NextResponse.json({ product: data });
    }
    const { data, error } = await query.order("published_at", { ascending: false }).limit(200);
    if (error) throw error;
    return NextResponse.json({ products: data ?? [] });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message === "UNAUTHENTICATED" ? 401 : message === "FORBIDDEN" ? 403 : 503;
    return NextResponse.json({ error: status === 401 ? "Sign in to browse digital resources." : status === 403 ? "Student access is required." : "The digital marketplace is temporarily unavailable. The catalogue setup may still be pending." }, { status });
  }
}
