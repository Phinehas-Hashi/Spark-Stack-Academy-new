import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
export const runtime = "nodejs";

export async function GET() {
  try {
    await requireAcademyUser(["founder"]);
    const db = createSupabaseAdminClient();
    const { data, error } = await db.from("payment_refund_requests")
      .select("id,payment_transaction_id,payer_id,amount_kes,requested_amount_kes,transaction_fee_deduction_kes,fee_verified_by,fee_verified_at,fee_note,proof_storage_path,proof_original_filename,proof_mime_type,proof_size_bytes,proof_uploaded_at,reason,exception_type,refund_policy_version,policy_acknowledged_at,status,reviewer_id,reviewed_at,reviewer_note,provider_reference,created_at,paid_at")
      .order("created_at", { ascending: false }).limit(200);
    if (error) throw error;
    const paymentIds = [...new Set((data || []).map(x => x.payment_transaction_id))];
    const payerIds = [...new Set((data || []).map(x => x.payer_id))];
    const [{ data: payments }, { data: people }] = await Promise.all([
      paymentIds.length ? db.from("payment_transactions").select("id,order_type,amount_kes,provider_receipt,refunded_amount_kes,status").in("id", paymentIds) : Promise.resolve({ data: [] }),
      payerIds.length ? db.from("profiles").select("id,full_name,email").in("id", payerIds) : Promise.resolve({ data: [] }),
    ]);
    const paymentMap = new Map((payments || []).map(x => [x.id, x]));
    const peopleMap = new Map((people || []).map(x => [x.id, x]));
    const refunds = await Promise.all((data || []).map(async x => {
      let proofUrl: string | null = null;
      if (x.proof_storage_path) {
        const { data: signed } = await db.storage.from("payment-refund-evidence").createSignedUrl(x.proof_storage_path, 60);
        proofUrl = signed?.signedUrl || null;
      }
      return { ...x, proof_url: proofUrl, payment: paymentMap.get(x.payment_transaction_id) || null, payer: peopleMap.get(x.payer_id) || null };
    }));
    return NextResponse.json({ refunds });
  } catch { return NextResponse.json({ error: "Founder authorization required." }, { status: 403 }); }
}

export async function PATCH(request: Request) {
  try {
    const { profile } = await requireAcademyUser(["founder"]);
    const body = await request.json() as { refundRequestId?: string; action?: string; note?: string; providerReference?: string; transactionFeeDeductionKes?: number };
    const id = String(body.refundRequestId || "");
    const action = String(body.action || "");
    const note = String(body.note || "").trim().slice(0, 500);
    if (!/^[0-9a-f-]{36}$/i.test(id) || !["approve", "reject", "processing", "paid", "fee_adjusted"].includes(action)) {
      return NextResponse.json({ error: "Invalid refund review action." }, { status: 400 });
    }
    const db = createSupabaseAdminClient();
    if (action === "fee_adjusted") {
      const { data: refund, error: readError } = await db.from("payment_refund_requests")
        .select("id,status,requested_amount_kes,amount_kes,proof_storage_path")
        .eq("id", id).maybeSingle();
      if (readError || !refund) throw new Error("Refund request not found.");
      if (refund.status !== "requested" || !refund.proof_storage_path) throw new Error("A pending request with uploaded payment proof is required before fee verification.");
      const gross = Number(refund.requested_amount_kes ?? refund.amount_kes);
      const fee = Number(body.transactionFeeDeductionKes);
      if (!Number.isFinite(fee) || fee < 0 || fee >= gross || note.length < 8) {
        return NextResponse.json({ error: "Enter the verified provider fee and a note identifying its evidence source. The fee must be less than the gross request." }, { status: 400 });
      }
      const net = Math.round((gross - fee + Number.EPSILON) * 100) / 100;
      const { data: updated, error: updateError } = await db.from("payment_refund_requests").update({
        requested_amount_kes: gross, transaction_fee_deduction_kes: fee, amount_kes: net,
        fee_verified_by: profile.id, fee_verified_at: new Date().toISOString(), fee_note: note,
      }).eq("id", id).eq("status", "requested").select("id").maybeSingle();
      if (updateError) throw updateError;
      if (!updated) throw new Error("Refund request changed during review. Refresh the finance desk and try again.");
      const { error: eventError } = await db.from("payment_refund_events").insert({
        refund_request_id: id, actor_profile_id: profile.id, event_type: "fee_adjusted",
        previous_status: "requested", new_status: "requested",
        note: `Gross KES ${gross.toFixed(2)} less verified provider fee KES ${fee.toFixed(2)} = net KES ${net.toFixed(2)}. ${note}`,
      });
      if (eventError) throw eventError;
      const { error: auditError } = await db.from("audit_logs").insert({ actor_profile_id: profile.id, action: "payment_refund_fee_verified", resource_type: "payment_refund_requests", resource_id: id, metadata: { gross_kes: gross, transaction_fee_deduction_kes: fee, net_refund_kes: net, fee_source_note: note } });
      if (auditError) throw auditError;
      return NextResponse.json({ success: true, requestedAmountKes: gross, transactionFeeDeductionKes: fee, netRefundKes: net });
    }
    if (action === "paid") {
      const reference = String(body.providerReference || "").trim();
      if (reference.length < 5 || reference.length > 80) return NextResponse.json({ error: "Enter the confirmed M-Pesa/provider refund reference." }, { status: 400 });
      const { data, error } = await db.rpc("complete_payment_refund", {
        p_refund_request_id: id, p_actor_id: profile.id, p_provider_reference: reference,
      });
      if (error) throw error;
      await db.from("audit_logs").insert({ actor_profile_id: profile.id, action: "payment_refund_paid", resource_type: "payment_refund_requests", resource_id: id, metadata: { provider_reference: reference, refund_transaction_id: data?.refund_transaction_id } });
      return NextResponse.json({ success: true, ...data });
    }
    if (action === "approve") {
      const { data: refund, error: readError } = await db.from("payment_refund_requests")
        .select("requested_amount_kes,transaction_fee_deduction_kes,fee_verified_by,proof_storage_path,exception_type,refund_policy_version,policy_acknowledged_at")
        .eq("id", id).maybeSingle();
      if (readError || !refund) throw new Error("Refund request not found.");
      if (!refund.proof_storage_path || !refund.fee_verified_by || refund.requested_amount_kes == null || !refund.exception_type || refund.refund_policy_version !== "2026-12-08-v1" || !refund.policy_acknowledged_at) {
        return NextResponse.json({ error: "An eligible exception category, current policy acknowledgement, payment proof and verified transaction-fee decision are required before approval." }, { status: 409 });
      }
    }
    const { data, error } = await db.rpc("review_payment_refund", {
      p_refund_request_id: id, p_actor_id: profile.id, p_action: action, p_note: note,
    });
    if (error) throw error;
    await db.from("audit_logs").insert({ actor_profile_id: profile.id, action: "payment_refund_" + action, resource_type: "payment_refund_requests", resource_id: id, metadata: { note, status: data?.status } });
    return NextResponse.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Refund review failed.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
