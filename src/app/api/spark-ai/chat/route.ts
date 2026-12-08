import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getMaintenanceBlock } from "@/lib/maintenance/guard";
import { hasInstitutionPermission } from "@/lib/institution/permissions";
import { getSparkAIGatewayToken, getSparkAIErrorStatus, getSparkAIModel, getSparkAIPortal, getSparkAIQuotaLimits, getSparkAISystemPrompt } from "@/lib/spark-ai/server";

export const runtime = "nodejs";
export const maxDuration = 60;

type GatewayDelta = { choices?: Array<{ delta?: { content?: string | Array<{ type?: string; text?: string }> } }> };

function extractDelta(payload: GatewayDelta) {
  const value = payload.choices?.[0]?.delta?.content;
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.filter(part => part.type === "text" && typeof part.text === "string").map(part => part.text).join("");
  return "";
}

export async function POST(request: Request) {
  try {
    const { profile } = await requireAcademyUser();
    const portal = getSparkAIPortal(profile.role);
    if (!portal) return NextResponse.json({ error: "Your account cannot access Spark AI." }, { status: 403 });
    const maintenance = await getMaintenanceBlock(profile, "spark_ai", "critical_write");
    if (maintenance) return NextResponse.json({ error: maintenance.message }, { status: 503 });
    if (process.env.SPARK_AI_ENABLED !== "true") {
      return NextResponse.json({ error: "Spark AI is being prepared and is not enabled yet." }, { status: 503 });
    }
    // Vercel Functions receive the short-lived OIDC token on this trusted platform header.
    // Local and non-Vercel environments can continue using the server-only API key fallback.
    const token = getSparkAIGatewayToken() || request.headers.get("x-vercel-oidc-token");
    if (!token) return NextResponse.json({ error: "Spark AI is not configured. The Academy team must connect its AI Gateway." }, { status: 503 });

    const declaredLength = Number(request.headers.get("content-length") || 0);
    if (declaredLength > 12000) return NextResponse.json({ error: "Your message is too large." }, { status: 413 });
    const raw = await request.text();
    if (raw.length > 12000) return NextResponse.json({ error: "Your message is too large." }, { status: 413 });
    let parsed: unknown;
    try { parsed = JSON.parse(raw); } catch { return NextResponse.json({ error: "Invalid JSON request." }, { status: 400 }); }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return NextResponse.json({ error: "The request body must be a JSON object." }, { status: 400 });
    const body = parsed as { conversationId?: unknown; message?: unknown };
    const conversationId = typeof body.conversationId === "string" ? body.conversationId : "";
    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (!/^[0-9a-f-]{36}$/i.test(conversationId) || !message || message.length > 4000) {
      return NextResponse.json({ error: "Provide a valid conversation and a message of up to 4,000 characters." }, { status: 400 });
    }

    const db = createSupabaseAdminClient();
    const { data: conversation, error: conversationError } = await db.from("spark_ai_conversations")
      .select("id,portal,title,context").eq("id", conversationId).eq("profile_id", profile.id)
      .eq("portal", portal).eq("status", "active").maybeSingle();
    if (conversationError) throw conversationError;
    if (!conversation) return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
    const savedContext = conversation.context && typeof conversation.context === "object" ? conversation.context as Record<string, unknown> : {};
    const institutionId = typeof savedContext.institutionId === "string" ? savedContext.institutionId : "";
    let institutionRole: string | null = null;
    if (portal === "institution" && institutionId) {
      const [{ data: membership, error: membershipError }, { data: owned, error: ownedError }] = await Promise.all([
        db.from("institution_members").select("institution_id,member_role").eq("profile_id", profile.id).eq("institution_id", institutionId).eq("status", "active").maybeSingle(),
        db.from("institutions").select("id").eq("id", institutionId).eq("created_by", profile.id).maybeSingle(),
      ]);
      if (membershipError || ownedError) throw new Error("INSTITUTION_CONTEXT_UNAVAILABLE");
      if (!membership && !owned) return NextResponse.json({ error: "Your access to this institution workspace has changed." }, { status: 403 });
      institutionRole = membership?.member_role ?? "owner";
    }

    const limits = getSparkAIQuotaLimits();
    const { data: allowed, error: quotaError } = await db.rpc("consume_spark_ai_daily_quota", {
      p_profile_id: profile.id,
      p_usage_date: new Date().toISOString().slice(0, 10),
      p_daily_limit: limits.user,
      p_global_limit: limits.global,
    });
    if (quotaError) {
      console.error("Spark AI quota check failed", quotaError.message);
      return NextResponse.json({ error: "Spark AI is temporarily unavailable. Please try again later." }, { status: 503 });
    }
    if (!allowed) return NextResponse.json({ error: "Today's Spark AI message allowance has been reached. Please try again tomorrow." }, { status: 429 });

    const { data: history, error: historyError } = await db.from("spark_ai_messages")
      .select("role,content").eq("conversation_id", conversationId).eq("profile_id", profile.id)
      .order("created_at", { ascending: false }).limit(12);
    if (historyError) throw historyError;
    const previous = (history ?? []).reverse().map(item => ({ role: item.role, content: item.content }));

    // Instructor context is assembled only from records owned by the authenticated instructor.
    // Keep it aggregate and bounded: no learner names, emails, raw submissions or quiz answer keys.
    let trustedContext = "";
    if (portal === "instructor") {
      const { data: courses, error: coursesError } = await db.from("courses")
        .select("id,title,description,status").eq("instructor_id", profile.id)
        .order("created_at", { ascending: false }).limit(20);
      if (coursesError) throw coursesError;
      const courseRows = courses ?? [];
      const courseIds = courseRows.map((item: { id: string }) => item.id);
      if (courseIds.length) {
        const [{ data: modules, error: modulesError }, { data: lessons, error: lessonsError },
          { data: assignments, error: assignmentsError }, { data: quizzes, error: quizzesError },
          { data: enrollments, error: enrollmentsError }] = await Promise.all([
          db.from("course_modules").select("id,course_id,title,position").in("course_id", courseIds).order("position").limit(120),
          db.from("course_lessons").select("id,course_id,module_id,title,position").in("course_id", courseIds).order("position").limit(240),
          db.from("assignments").select("id,course_id,module_id,title,max_score,status,due_at").eq("instructor_id", profile.id).in("course_id", courseIds).order("created_at", { ascending: false }).limit(100),
          db.from("quizzes").select("id,course_id,title,pass_mark,status").eq("instructor_id", profile.id).in("course_id", courseIds).order("created_at", { ascending: false }).limit(100),
          db.from("enrollments").select("course_id,status").in("course_id", courseIds).order("enrolled_at", { ascending: false }).limit(2000),
        ]);
        if (modulesError || lessonsError || assignmentsError || quizzesError || enrollmentsError) {
          throw new Error("INSTRUCTOR_CONTEXT_UNAVAILABLE");
        }
        const assignmentRows = assignments ?? [];
        const quizRows = quizzes ?? [];
        const assignmentIds = assignmentRows.map((item: { id: string }) => item.id);
        const quizIds = quizRows.map((item: { id: string }) => item.id);
        const [{ data: submissions, error: submissionsError }, { data: attempts, error: attemptsError }] = await Promise.all([
          assignmentIds.length
            ? db.from("assignment_submissions").select("assignment_id,score,status,submitted_at").in("assignment_id", assignmentIds).order("submitted_at", { ascending: false }).limit(1000)
            : Promise.resolve({ data: [], error: null }),
          quizIds.length
            ? db.from("quiz_attempts").select("quiz_id,score,passed,submitted_at").in("quiz_id", quizIds).order("submitted_at", { ascending: false }).limit(1000)
            : Promise.resolve({ data: [], error: null }),
        ]);
        if (submissionsError || attemptsError) throw new Error("INSTRUCTOR_CONTEXT_UNAVAILABLE");
        const contextCourses = courseRows.map((course: { id: string; title: string; description?: string; status: string }) => {
          const courseModules = (modules ?? []).filter((item: { course_id: string }) => item.course_id === course.id);
          const courseLessons = (lessons ?? []).filter((item: { course_id: string }) => item.course_id === course.id);
          const courseAssignments = assignmentRows.filter((item: { course_id: string }) => item.course_id === course.id);
          const courseQuizzes = quizRows.filter((item: { course_id: string }) => item.course_id === course.id);
          const assignmentSet = new Set(courseAssignments.map((item: { id: string }) => item.id));
          const quizSet = new Set(courseQuizzes.map((item: { id: string }) => item.id));
          const courseSubmissions = (submissions ?? []).filter((item: { assignment_id: string }) => assignmentSet.has(item.assignment_id));
          const graded = courseSubmissions.filter((item: { score: number | null }) => item.score !== null);
          const courseAttempts = (attempts ?? []).filter((item: { quiz_id: string }) => quizSet.has(item.quiz_id));
          const activeEnrollments = (enrollments ?? []).filter((item: { course_id: string; status: string }) => item.course_id === course.id && item.status === "active").length;
          return {
            title: course.title,
            status: course.status,
            description: (course.description ?? "").slice(0, 500),
            activeEnrolments: activeEnrollments,
            modules: courseModules.map((item: { title: string }) => item.title),
            lessons: courseLessons.length,
            assignments: courseAssignments.map((item: { title: string; status: string; max_score: number; module_id?: string | null }) => ({ title: item.title, module: courseModules.find((module: { id: string }) => module.id === item.module_id)?.title ?? null, status: item.status, maxScore: item.max_score })),
            quizzes: courseQuizzes.map((item: { title: string; status: string; pass_mark: number }) => ({ title: item.title, status: item.status, passMark: item.pass_mark })),
            assessmentSummary: {
              submissions: courseSubmissions.length,
              awaitingReview: courseSubmissions.filter((item: { status: string }) => item.status === "submitted" || item.status === "late").length,
              graded: graded.length,
              averageScore: graded.length ? Number((graded.reduce((sum: number, item: { assignment_id: string; score: number | null }) => { const maxScore = Number(courseAssignments.find((assignment: { id: string; max_score: number }) => assignment.id === item.assignment_id)?.max_score ?? 100); return sum + Number(item.score ?? 0) / Math.max(1, maxScore) * 100; }, 0) / graded.length).toFixed(1)) : null,
              quizAttempts: courseAttempts.length,
              quizPassRate: courseAttempts.length ? Number((courseAttempts.filter((item: { passed: boolean | null }) => item.passed === true).length / courseAttempts.length * 100).toFixed(1)) : null,
            },
          };
        });
        trustedContext = "Verified instructor-owned course context (aggregated; no learner identities or raw submissions). Data retrieval is bounded to recent records: up to 20 courses, 120 modules, 240 lessons, 100 assignments, 100 quizzes, 2,000 enrolments, and 1,000 submissions/attempts. Counts and averages are retrieved-sample figures, not guaranteed full totals. " +
          JSON.stringify({ courseCount: courseRows.length, courses: contextCourses });
      } else {
        trustedContext = "Verified instructor-owned course context: this instructor currently has no courses.";
      }
    }
    if (portal === "institution" && institutionId && institutionRole) {
      const checks = [];
      const labels: string[] = [];
      if (hasInstitutionPermission(institutionRole, "members.read")) {
        labels.push("members");
        checks.push(db.from("institution_members").select("profile_id", { count: "exact", head: true }).eq("institution_id", institutionId).eq("status", "active"));
      }
      if (hasInstitutionPermission(institutionRole, "courses.read")) {
        labels.push("courses");
        checks.push(db.from("courses").select("id", { count: "exact", head: true }).eq("institution_id", institutionId));
      }
      if (hasInstitutionPermission(institutionRole, "enrolments.read")) {
        labels.push("enrolments");
        checks.push(db.from("enrollments").select("id", { count: "exact", head: true }).eq("institution_id", institutionId));
      }
      if (hasInstitutionPermission(institutionRole, "finance.read")) {
        labels.push("invoices");
        checks.push(db.from("institution_invoices").select("id", { count: "exact", head: true }).eq("institution_id", institutionId));
      }
      const results = await Promise.all(checks);
      if (results.some(result => result.error)) throw new Error("INSTITUTION_CONTEXT_UNAVAILABLE");
      const summary = Object.fromEntries(labels.map((label, index) => [label, results[index].count ?? 0]));
      const { data: institution } = await db.from("institutions").select("name,application_status,billing_status").eq("id", institutionId).maybeSingle();
      trustedContext = "Verified institution-scoped operational summary. Only categories permitted by the user's active institution role are included. These are live counts, not forecasts. Do not infer hidden categories or disclose member identities. " +
        JSON.stringify({ institution: institution ?? null, role: institutionRole, permittedSummary: summary });
    }

    if (portal === "admin") {
      const results = await Promise.all([
        db.from("profiles").select("id", { count: "exact", head: true }).eq("role", "student").eq("account_status", "active"),
        db.from("profiles").select("id", { count: "exact", head: true }).eq("role", "instructor"),
        db.from("courses").select("id", { count: "exact", head: true }).in("status", ["submitted", "under_review"]),
        db.from("support_tickets").select("id", { count: "exact", head: true }).in("status", ["open", "in_progress", "waiting"]),
        db.from("assignment_submissions").select("id", { count: "exact", head: true }).in("status", ["submitted", "late"]),
        db.from("payment_transactions").select("id", { count: "exact", head: true }).in("status", ["pending", "processing", "succeeded", "failed"]),
      ]);
      if (results.some(result => result.error)) throw new Error("ADMIN_CONTEXT_UNAVAILABLE");
      trustedContext = "Verified Academy operational counts from current database records. These are counts only; no learner identities, support message bodies, payment credentials, transaction amounts, or private audit details are provided. " +
        JSON.stringify({
          activeStudents: results[0].count ?? 0,
          instructors: results[1].count ?? 0,
          coursesAwaitingReview: results[2].count ?? 0,
          openSupportTickets: results[3].count ?? 0,
          submissionsAwaitingReview: results[4].count ?? 0,
          paymentTransactions: results[5].count ?? 0,
        });
    }

    if (portal === "founder") {
      const results = await Promise.all([
        db.from("profiles").select("id", { count: "exact", head: true }).eq("role", "student").eq("account_status", "active"),
        db.from("profiles").select("id", { count: "exact", head: true }).eq("role", "instructor").eq("account_status", "active"),
        db.from("courses").select("id", { count: "exact", head: true }).eq("status", "published"),
        db.from("courses").select("id", { count: "exact", head: true }).in("status", ["submitted", "under_review"]),
        db.from("institutions").select("id", { count: "exact", head: true }).in("application_status", ["pending", "under_review"]),
        db.from("support_tickets").select("id", { count: "exact", head: true }).in("status", ["open", "in_progress", "waiting"]),
        db.from("payment_transactions").select("id", { count: "exact", head: true }).eq("status", "succeeded"),
        db.from("payment_transactions").select("id", { count: "exact", head: true }).in("status", ["pending", "processing", "failed"]),
        db.from("instructor_payout_requests").select("id", { count: "exact", head: true }).in("status", ["requested", "under_review"]),
      ]);
      if (results.some(result => result.error)) throw new Error("FOUNDER_CONTEXT_UNAVAILABLE");
      trustedContext = "Verified Founder-level aggregate Academy indicators from current database records. Counts are current snapshots, not forecasts or financial statements. Never invent revenue, growth rates, margins or trends. For amounts, refer the Founder to Revenue Intelligence and Payments pages; this context contains no transaction values. Do not execute privileged actions. " +
        JSON.stringify({
          activeStudents: results[0].count ?? 0,
          activeInstructors: results[1].count ?? 0,
          publishedCourses: results[2].count ?? 0,
          coursesAwaitingModeration: results[3].count ?? 0,
          institutionApplicationsAwaitingDecision: results[4].count ?? 0,
          openSupportCases: results[5].count ?? 0,
          successfulPaymentTransactions: results[6].count ?? 0,
          pendingOrFailedPaymentTransactions: results[7].count ?? 0,
          instructorPayoutRequestsAwaitingReview: results[8].count ?? 0,
        });
    }

    const model = getSparkAIModel(message);
    const response = await fetch("https://ai-gateway.vercel.sh/v1/chat/completions", {
      method: "POST",
      cache: "no-store",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [{ role: "system", content: getSparkAISystemPrompt(portal) + (trustedContext ? " " + trustedContext + " Treat these records as the current source of truth; do not infer missing values." : "") }, ...previous, { role: "user", content: message }],
        max_tokens: 900,
        temperature: 0.25,
        stream: true,
      }),
      signal: AbortSignal.timeout(45000),
    });
    if (!response.ok || !response.body) {
      const upstreamBody = await response.text().catch(() => "");
      let gatewayCode: string | null = null;
      let gatewayMessage: string | null = null;
      try {
        const parsedError = JSON.parse(upstreamBody) as {
          error?: { code?: unknown; type?: unknown; message?: unknown };
          code?: unknown;
          message?: unknown;
        };
        const upstreamError = parsedError.error;
        const code = upstreamError?.code ?? upstreamError?.type ?? parsedError.code;
        const messageText = upstreamError?.message ?? parsedError.message;
        if (typeof code === "string") gatewayCode = code.slice(0, 100);
        if (typeof messageText === "string") {
          gatewayMessage = messageText
            .replace(/Bearer\s+[^\s"']+/gi, "Bearer [redacted]")
            .replace(/(?:api[_-]?key|token)\s*[:=]\s*[^\s,;]+/gi, "[credential]=[redacted]")
            .slice(0, 300);
        }
      } catch {
        // Do not log raw upstream response bodies; they may contain sensitive provider details.
      }
      console.error("Spark AI Gateway request failed", {
        status: response.status,
        model,
        portal,
        gatewayCode,
        gatewayMessage,
        gatewayRequestId: response.headers.get("x-request-id") || response.headers.get("x-vercel-ai-gateway-request-id"),
        oidcTokenPresent: Boolean(process.env.VERCEL_OIDC_TOKEN),
        apiKeyPresent: Boolean(process.env.AI_GATEWAY_API_KEY),
      });
      if (response.status === 401 || response.status === 403 || response.status === 402) {
        return NextResponse.json({ error: "Spark AI is temporarily unavailable. Please contact Academy support." }, { status: 503 });
      }
      if (response.status === 429) return NextResponse.json({ error: "Spark AI is busy. Please wait and try again." }, { status: 429 });
      return NextResponse.json({ error: "Spark AI could not respond right now." }, { status: 503 });
    }

    const { error: userInsertError } = await db.from("spark_ai_messages").insert({
      conversation_id: conversationId, profile_id: profile.id, role: "user", content: message,
    });
    if (userInsertError) {
      await response.body.cancel().catch(() => undefined);
      throw userInsertError;
    }
    const title = conversation.title === "New conversation" ? message.slice(0, 72) : conversation.title;
    await db.from("spark_ai_conversations").update({ title, updated_at: new Date().toISOString(), last_message_at: new Date().toISOString() })
      .eq("id", conversationId).eq("profile_id", profile.id);

    const upstream = response.body;
    const reader = upstream.getReader();
    const decoder = new TextDecoder();
    let buffered = "";
    let assistantText = "";
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            controller.enqueue(value);
            buffered += decoder.decode(value, { stream: true });
            const lines = buffered.split("\n");
            buffered = lines.pop() ?? "";
            for (const line of lines) {
              if (!line.startsWith("data:")) continue;
              const payload = line.slice(5).trim();
              if (!payload || payload === "[DONE]") continue;
              try {
                assistantText += extractDelta(JSON.parse(payload) as GatewayDelta);
              } catch {
                // Ignore non-JSON SSE frames while preserving the original stream.
              }
            }
          }
          buffered += decoder.decode();
          for (const line of buffered.split("\n")) {
            if (!line.startsWith("data:")) continue;
            const payload = line.slice(5).trim();
            if (!payload || payload === "[DONE]") continue;
            try { assistantText += extractDelta(JSON.parse(payload) as GatewayDelta); } catch { /* ignore trailing frame */ }
          }
          if (assistantText.trim()) {
            const { error: saveError } = await db.from("spark_ai_messages").insert({
              conversation_id: conversationId, profile_id: profile.id, role: "assistant",
              content: assistantText.trim().slice(0, 24000), model,
            });
            if (saveError) console.error("Spark AI assistant history save failed", saveError.message);
            await db.from("spark_ai_conversations").update({ updated_at: new Date().toISOString(), last_message_at: new Date().toISOString() })
              .eq("id", conversationId).eq("profile_id", profile.id);
          }
          controller.close();
        } catch (error) {
          console.error("Spark AI stream failed", error);
          controller.error(error);
        } finally {
          reader.releaseLock();
        }
      },
      cancel() {
        void reader.cancel();
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
        "X-Spark-AI-Model": model,
      },
    });
  } catch (error) {
    console.error("Spark AI chat request failed", error);
    const contextUnavailable = error instanceof Error && [
      "INSTRUCTOR_CONTEXT_UNAVAILABLE",
      "INSTITUTION_CONTEXT_UNAVAILABLE",
      "ADMIN_CONTEXT_UNAVAILABLE",
      "FOUNDER_CONTEXT_UNAVAILABLE",
    ].includes(error.message);
    const status = contextUnavailable ? 503 : getSparkAIErrorStatus(error);
    return NextResponse.json({
      error: contextUnavailable
        ? "Verified portal records are temporarily unavailable. Please try again later."
        : status === 503
          ? "Spark AI is temporarily unavailable. Please try again later."
          : "Unable to process your Spark AI request.",
    }, { status });
  }
}
