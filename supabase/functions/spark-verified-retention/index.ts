import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const BUCKET = "spark-verification-evidence";
const RETENTION_DAYS = 90;
const BATCH_SIZE = 100;

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405, headers: { "content-type": "application/json" },
    });
  }

  const token = request.headers.get("x-retention-token");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!token || !supabaseUrl || !serviceRoleKey) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401, headers: { "content-type": "application/json" },
    });
  }

  const db = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authorized, error: authError } = await db.rpc(
    "is_spark_verified_retention_authorized",
    { p_token: token },
  );
  if (authError || authorized !== true) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401, headers: { "content-type": "application/json" },
    });
  }

  const cutoff = new Date(Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const { data: applications, error: applicationError } = await db
    .from("verification_applications")
    .select("id")
    .in("status", ["approved", "rejected"])
    .not("decided_at", "is", null)
    .lte("decided_at", cutoff)
    .is("retention_completed_at", null)
    .order("decided_at", { ascending: true })
    .limit(BATCH_SIZE);

  if (applicationError) {
    return new Response(JSON.stringify({ error: "Could not load retention candidates" }), {
      status: 500, headers: { "content-type": "application/json" },
    });
  }

  let completed = 0;
  let failed = 0;
  let evidenceRemoved = 0;
  let reviewRowsRemoved = 0;
  let applicationAuditRowsRemoved = 0;

  for (const application of applications ?? []) {
    const { data: evidence, error: evidenceError } = await db
      .from("verification_evidence")
      .select("id,storage_path")
      .eq("application_id", application.id);

    if (evidenceError) {
      failed++;
      continue;
    }

    const paths = (evidence ?? []).map((item) => item.storage_path);
    if (paths.length) {
      const { error: storageError } = await db.storage.from(BUCKET).remove(paths);
      if (storageError) {
        failed++;
        continue;
      }
    }

    const evidenceIds = (evidence ?? []).map((item) => item.id);

    const { error: appAuditError, count: appAuditCount } = await db
      .from("audit_logs")
      .delete({ count: "exact" })
      .like("action", "spark_verification_%")
      .eq("resource_type", "verification_applications")
      .eq("resource_id", application.id);
    if (appAuditError) {
      failed++;
      continue;
    }

    let evidenceAuditCount = 0;
    if (evidenceIds.length) {
      const { error: evidenceAuditError, count } = await db
        .from("audit_logs")
        .delete({ count: "exact" })
        .like("action", "spark_verification_%")
        .eq("resource_type", "verification_evidence")
        .in("resource_id", evidenceIds);
      if (evidenceAuditError) {
        failed++;
        continue;
      }
      evidenceAuditCount = count ?? 0;
    }

    const { error: reviewDeleteError, count: reviewCount } = await db
      .from("verification_reviews")
      .delete({ count: "exact" })
      .eq("application_id", application.id);
    if (reviewDeleteError) {
      failed++;
      continue;
    }

    const { error: evidenceDeleteError } = await db
      .from("verification_evidence")
      .delete()
      .eq("application_id", application.id);
    if (evidenceDeleteError) {
      failed++;
      continue;
    }

    const { error: markError } = await db
      .from("verification_applications")
      .update({ retention_completed_at: new Date().toISOString() })
      .eq("id", application.id)
      .is("retention_completed_at", null);
    if (markError) {
      failed++;
      continue;
    }

    completed++;
    evidenceRemoved += paths.length;
    reviewRowsRemoved += reviewCount ?? 0;
    applicationAuditRowsRemoved += (appAuditCount ?? 0) + evidenceAuditCount;
  }

  // Founder-issued grant/lifecycle events have no application decision date;
  // their own event timestamp starts the same 90-day retention clock.
  const { count: founderAuditRowsRemoved, error: founderAuditError } = await db
    .from("audit_logs")
    .delete({ count: "exact" })
    .like("action", "spark_verification_founder_%")
    .eq("resource_type", "verification_records")
    .lt("created_at", cutoff);

  if (founderAuditError) {
    failed++;
  }

  return new Response(JSON.stringify({
    ok: failed === 0,
    retentionDays: RETENTION_DAYS,
    cutoff,
    applicationsCompleted: completed,
    applicationsFailed: failed,
    evidenceObjectsRemoved: evidenceRemoved,
    reviewHistoryRowsRemoved: reviewRowsRemoved,
    applicationAuditRowsRemoved,
    founderAuditRowsRemoved: founderAuditRowsRemoved ?? 0,
  }), {
    status: failed === 0 ? 200 : 207,
    headers: { "content-type": "application/json" },
  });
});
