import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

type PurchaseRow = {
  id: string;
  student_id: string;
  source: "free" | "mpesa";
  status: string;
  payment_transaction_id: string | null;
  product: { id: string; title: string; storage_path: string; file_name: string } | null;
};

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ purchaseId: string }> }
) {
  try {
    const { profile } = await requireAcademyUser(["student"]);
    const { purchaseId } = await params;
    if (!/^[0-9a-f-]{36}$/i.test(purchaseId)) {
      return NextResponse.json({ error: "Invalid download request." }, { status: 400 });
    }
    const db = createSupabaseAdminClient();
    const { data, error } = await db.from("digital_product_purchases")
      .select("id,student_id,source,status,payment_transaction_id,product:digital_products(id,title,storage_path,file_name)")
      .eq("id", purchaseId).eq("student_id", profile.id).eq("status", "granted").maybeSingle();
    if (error) throw error;
    const purchase = data as unknown as PurchaseRow | null;
    if (!purchase?.product?.storage_path) {
      return NextResponse.json({ error: "This download is not available to your account." }, { status: 404 });
    }
    if (purchase.source === "mpesa") {
      if (!purchase.payment_transaction_id) return NextResponse.json({ error: "The payment entitlement could not be verified." }, { status: 403 });
      const { data: payment, error: paymentError } = await db.from("payment_transactions")
        .select("status").eq("id", purchase.payment_transaction_id).eq("payer_id", profile.id).maybeSingle();
      if (paymentError || payment?.status !== "succeeded") {
        return NextResponse.json({ error: "A confirmed payment is required before downloading." }, { status: 403 });
      }
    }
    const { data: signed, error: signError } = await db.storage.from("ssa-digital-products")
      .createSignedUrl(purchase.product.storage_path, 120, { download: purchase.product.file_name });
    if (signError || !signed?.signedUrl) {
      return NextResponse.json({ error: "A secure download link could not be created. Try again." }, { status: 503 });
    }
    return NextResponse.json({ url: signed.signedUrl, fileName: purchase.product.file_name, expiresIn: 120 }, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message === "UNAUTHENTICATED" ? 401 : message === "FORBIDDEN" ? 403 : 503;
    return NextResponse.json({ error: status === 401 ? "Sign in to download this resource." : "The download service is temporarily unavailable." }, { status });
  }
}
