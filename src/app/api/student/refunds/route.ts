import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
export const runtime = "nodejs";

const MAX_PROOF_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "application/pdf"]);
const REFUND_POLICY_VERSION = "2026-12-08-v1";
const ALLOWED_EXCEPTIONS = new Set([
  "duplicate_payment",
  "non_delivery",
  "academy_error",
  "academy_cancellation",
  "legal_requirement",
]);

export async function POST(request: Request) {
  let uploadedPath: string | null = null;
  const db = createSupabaseAdminClient();
  try {
    const { profile } = await requireAcademyUser(["student"]);
    const form = await request.formData();
    const paymentTransactionId = String(form.get("paymentTransactionId") || "");
    const amount = Number(form.get("amountKes"));
    const reason = String(form.get("reason") || "").trim();
    const exceptionType = String(form.get("exceptionType") || "");
    const policyAcknowledged = form.get("policyAcknowledged") === "true";
    const proof = form.get("proof");
    if (!/^[0-9a-f-]{36}$/i.test(paymentTransactionId) || !Number.isFinite(amount) || amount <= 0 || reason.length < 10 || reason.length > 1000) {
      return NextResponse.json({ error: "Provide a valid payment, refund amount and reason (at least 10 characters)." }, { status: 400 });
    }
    if (!ALLOWED_EXCEPTIONS.has(exceptionType)) {
      return NextResponse.json({ error: "Refund requests are considered only for the listed exceptional circumstances." }, { status: 400 });
    }
    if (!policyAcknowledged) {
      return NextResponse.json({ error: "Please acknowledge the No-Return, Limited-Refund Policy before continuing." }, { status: 400 });
    }
    if (!(proof instanceof File) || proof.size < 1 || proof.size > MAX_PROOF_BYTES || !ALLOWED_TYPES.has(proof.type)) {
      return NextResponse.json({ error: "Upload payment proof as JPG, PNG or PDF (maximum 5 MB)." }, { status: 400 });
    }
    const bytes = Buffer.from(await proof.arrayBuffer());
    const isJpeg = proof.type === "image/jpeg" && bytes.length >= 3
      && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const isPng = proof.type === "image/png" && bytes.length >= 8
      && bytes.subarray(0, 8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]));
    const isPdf = proof.type === "application/pdf"
      && bytes.subarray(0, 5).toString("ascii") === "%PDF-";
    if (!isJpeg && !isPng && !isPdf) {
      return NextResponse.json({ error: "The uploaded file contents do not match a supported JPG, PNG or PDF proof file." }, { status: 400 });
    }
    const path = `${profile.id}/${randomUUID()}-${proof.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-100)}`;
    const { error: uploadError } = await db.storage.from("payment-refund-evidence").upload(path, bytes, {
      contentType: proof.type, upsert: false,
    });
    if (uploadError) throw uploadError;
    uploadedPath = path;

    const { data, error } = await db.rpc("request_payment_refund", {
      p_payment_transaction_id: paymentTransactionId,
      p_payer_id: profile.id,
      p_amount_kes: amount,
      p_reason: reason,
      p_exception_type: exceptionType,
      p_policy_version: REFUND_POLICY_VERSION,
    });
    if (error) throw error;
    const refundId = data?.refund_request_id;
    if (!refundId) throw new Error("Refund request was created without a reference.");
    const { error: updateError } = await db.from("payment_refund_requests").update({
      requested_amount_kes: amount,
      proof_storage_path: path,
      proof_original_filename: proof.name.slice(0, 180),
      proof_mime_type: proof.type,
      proof_size_bytes: proof.size,
      proof_uploaded_at: new Date().toISOString(),
    }).eq("id", refundId).eq("payer_id", profile.id);
    if (updateError) throw updateError;
    await db.from("payment_refund_events").insert({
      refund_request_id: refundId, actor_profile_id: profile.id, event_type: "proof_submitted",
      previous_status: "requested", new_status: "requested", note: "Customer payment proof uploaded.",
    });
    return NextResponse.json({ ...data, proofReceived: true }, { status: 201 });
  } catch (error) {
    if (uploadedPath) await db.storage.from("payment-refund-evidence").remove([uploadedPath]);
    const message = error instanceof Error ? error.message : "Refund request could not be submitted.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
