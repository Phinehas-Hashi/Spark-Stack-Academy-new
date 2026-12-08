import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getMaintenanceBlock } from "@/lib/maintenance/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f-]{36}$/i;
const REFERENCE = /^[A-Za-z0-9_-]{4,100}$/;
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MIME_TYPES = new Set(["image/jpeg", "image/png", "application/pdf"]);

export async function GET(request: Request) {
  try {
    const { profile } = await requireAcademyUser(["student","instructor","institution_owner","institution_staff"]);
    const paymentId = new URL(request.url).searchParams.get("paymentId") || "";
    if (!UUID.test(paymentId)) return NextResponse.json({ error: "A valid payment order is required." }, { status: 400 });
    const db = createSupabaseAdminClient();
    const { data, error } = await db.from("xdigitex_paylink_claims")
      .select("id,payment_transaction_id,status,provider_transaction_id,submitted_at,review_note,created_at")
      .eq("payment_transaction_id",paymentId).eq("payer_id",profile.id).maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Payment order not found." }, { status: 404 });
    const { data: payment, error: paymentError } = await db.from("payment_transactions")
      .select("status,amount_kes,currency,order_type,paid_at")
      .eq("id",paymentId).eq("payer_id",profile.id).maybeSingle();
    if (paymentError || !payment) return NextResponse.json({ error: "Payment order not found." }, { status: 404 });
    return NextResponse.json({ claim: data, payment: {
      status: payment.status, amountKes: payment.amount_kes,
      currency: payment.currency, orderType: payment.order_type, paidAt: payment.paid_at,
    } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return NextResponse.json({ error: message === "FORBIDDEN" ? "This account cannot submit payment proof." : "Your session could not be verified." }, { status: message === "FORBIDDEN" ? 403 : 401 });
  }
}

export async function POST(request: Request) {
  try {
    const { profile } = await requireAcademyUser(["student","instructor","institution_owner","institution_staff"]);
    const maintenance = await getMaintenanceBlock(profile, "payments", "critical_write");
    if (maintenance) return NextResponse.json({ error: maintenance.message, maintenance }, { status: 503, headers: { "Retry-After": "60" } });
    const blocked = request.headers.get("content-length");
    if (blocked && Number(blocked) > MAX_FILE_SIZE + 100_000) {
      return NextResponse.json({ error: "Receipt file exceeds the 5 MB limit." }, { status: 413 });
    }
    const form = await request.formData();
    const paymentId = String(form.get("paymentId") || "");
    const reference = String(form.get("transactionId") || "").trim();
    const note = String(form.get("note") || "").trim().slice(0,500);
    const file = form.get("receipt");
    if (!UUID.test(paymentId) || !REFERENCE.test(reference) || !(file instanceof File) || file.size < 1 || file.size > MAX_FILE_SIZE || !MIME_TYPES.has(file.type)) {
      return NextResponse.json({ error: "Enter a valid XDigi transaction ID and attach a JPG, PNG or PDF receipt up to 5 MB." }, { status: 400 });
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const isPng = bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
    const isPdf = bytes.subarray(0,5).toString("ascii") === "%PDF-";
    if (!(isJpeg || isPng || isPdf)) return NextResponse.json({ error: "The uploaded file content does not match an accepted receipt format." }, { status: 400 });

    const db = createSupabaseAdminClient();
    const { data: payment, error: paymentError } = await db.from("payment_transactions")
      .select("id,status,payer_id,provider,amount_kes,currency")
      .eq("id",paymentId).eq("payer_id",profile.id).eq("provider","xdigitex").maybeSingle();
    if (paymentError || !payment || !["initiated","pending"].includes(payment.status) || payment.currency !== "KES") {
      return NextResponse.json({ error: "This payment order is not available for proof submission." }, { status: 409 });
    }
    const { data: claim, error: claimError } = await db.from("xdigitex_paylink_claims")
      .select("id,status,receipt_storage_path").eq("payment_transaction_id",paymentId).eq("payer_id",profile.id).maybeSingle();
    if (claimError || !claim || !["awaiting_payment","needs_information"].includes(claim.status)) {
      return NextResponse.json({ error: "This payment claim cannot accept another submission." }, { status: 409 });
    }

    const path = profile.id + "/" + paymentId + "/" + randomUUID() + (isPdf ? ".pdf" : isPng ? ".png" : ".jpg");
    const { error: uploadError } = await db.storage.from("xdigitex-payment-receipts").upload(path,bytes,{
      contentType:file.type, upsert:false,
    });
    if (uploadError) throw new Error("Receipt could not be stored securely. Please retry.");
    const { data: updated, error: updateError } = await db.from("xdigitex_paylink_claims").update({
      provider_transaction_id:reference,
      receipt_storage_path:path,
      receipt_original_filename:file.name.slice(0,180),
      receipt_mime_type:file.type,
      receipt_size_bytes:file.size,
      customer_note:note,
      status:"submitted",
      submitted_at:new Date().toISOString(),
      reviewed_by:null,
      reviewed_at:null,
      review_note:"",
      updated_at:new Date().toISOString(),
    }).eq("id",claim.id).in("status",["awaiting_payment","needs_information"])
      .select("id,status").maybeSingle();
    if (updateError || !updated) {
      await db.storage.from("xdigitex-payment-receipts").remove([path]);
      if (updateError?.code === "23505") return NextResponse.json({ error: "This XDigi transaction ID has already been submitted. Contact support if you believe this is an error." }, { status: 409 });
      return NextResponse.json({ error: "The payment claim changed while submitting. Refresh and try again." }, { status: 409 });
    }
    if (claim.receipt_storage_path && claim.receipt_storage_path !== path) {
      await db.storage.from("xdigitex-payment-receipts").remove([claim.receipt_storage_path]);
    }
    return NextResponse.json({ success:true, claim:updated, message:"Receipt submitted. Your order remains locked until the Founder verifies the transaction in XDigi transaction history." });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return NextResponse.json({ error: message || "Payment proof could not be submitted." }, { status: message === "UNAUTHENTICATED" ? 401 : 400 });
  }
}
