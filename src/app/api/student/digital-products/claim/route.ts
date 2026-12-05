import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const { profile } = await requireAcademyUser(["student"]);
    const body = await request.json() as { productId?: string };
    const productId = String(body.productId ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(productId)) {
      return NextResponse.json({ error: "Invalid digital resource." }, { status: 400 });
    }
    const db = createSupabaseAdminClient();
    const { data: product, error: productError } = await db.from("digital_products")
      .select("id,title,price_kes,status").eq("id", productId).eq("status", "published").maybeSingle();
    if (productError) throw productError;
    if (!product || Number(product.price_kes) !== 0) {
      return NextResponse.json({ error: "This resource is not available as a free claim." }, { status: 409 });
    }
    const { data: existing, error: existingError } = await db.from("digital_product_purchases")
      .select("id,status").eq("student_id", profile.id).eq("product_id", product.id).maybeSingle();
    if (existingError) throw existingError;
    if (existing?.status === "granted") return NextResponse.json({ success: true, alreadyOwned: true, message: "This resource is already in your digital library." });
    if (existing) return NextResponse.json({ error: "A previous access record exists for this resource. Contact Academy support before trying again." }, { status: 409 });
    const { error } = await db.from("digital_product_purchases").insert({
      product_id: product.id, student_id: profile.id, amount_kes: 0, currency: "KES",
      source: "free", status: "granted",
    });
    if (error) {
      if (error.code === "23505") return NextResponse.json({ error: "This resource was added to your library in another request. Refresh your library." }, { status: 409 });
      throw error;
    }
    return NextResponse.json({ success: true, message: "Free resource added to your digital library." }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message === "UNAUTHENTICATED" ? 401 : message === "FORBIDDEN" ? 403 : 503;
    return NextResponse.json({ error: status === 401 ? "Sign in to claim this resource." : "The free resource could not be added. Please try again." }, { status });
  }
}
