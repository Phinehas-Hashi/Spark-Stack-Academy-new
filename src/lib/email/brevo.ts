import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

type EmailCategory = "transactional" | "course_updates" | "assignment_updates" | "payment_updates" | "announcements";
type QueueEmailInput = {
  to: string;
  subject: string;
  html: string;
  text: string;
  category?: EmailCategory;
  firebaseUid?: string | null;
  profileId?: string | null;
  dedupeKey?: string;
};

function escapeHtml(value: string) {
  const replacements: Record<string, string> = {
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  };
  return value.replace(/[&<>"']/g, (character) => replacements[character] || character);
}

export function academyEmailTemplate(title: string, message: string, action?: { label: string; url: string }) {
  const safeTitle = escapeHtml(title);
  const safeMessage = escapeHtml(message);
  const safeAction = action && /^https:\/\//i.test(action.url)
    ? `<p style="margin:28px 0"><a href="${escapeHtml(action.url)}" style="background:#c99a35;color:#171717;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:700">${escapeHtml(action.label)}</a></p>`
    : "";
  const html = `<!doctype html><html><body style="margin:0;background:#f4f4f5;font-family:Arial,sans-serif;color:#18181b"><main style="max-width:600px;margin:32px auto;padding:32px;background:#fff;border-radius:14px"><div style="font-size:13px;font-weight:700;letter-spacing:2px;color:#9a7426">SPARK STACK ACADEMY</div><h1 style="font-size:24px;margin:28px 0 16px">${safeTitle}</h1><p style="font-size:15px;line-height:1.7;white-space:pre-line">${safeMessage}</p>${safeAction}<hr style="border:0;border-top:1px solid #e4e4e7;margin:30px 0"><p style="font-size:12px;color:#71717a">Spark Stack International · Spark Stack Academy</p></main></body></html>`;
  return { html, text: `${title}\n\n${message}${action ? `\n\n${action.label}: ${action.url}` : ""}\n\nSpark Stack Academy` };
}

async function preferenceAllows(input: QueueEmailInput, category: EmailCategory) {
  if (category === "transactional" || !input.firebaseUid) return true;
  const db = createSupabaseAdminClient();
  const { data, error } = await db.from("account_preferences")
    .select("notification_preferences").eq("firebase_uid", input.firebaseUid).maybeSingle();
  if (error) throw error;
  const preferences = data?.notification_preferences as Record<string, unknown> | undefined;
  return preferences?.email === true && preferences[category] === true;
}

async function deliver(row: { id: string; recipient_email: string; subject: string; html_body: string; text_body: string }) {
  const apiKey = process.env.BREVO_API_KEY;
  const senderEmail = process.env.BREVO_SENDER_EMAIL || "notifications@sparkstackinternational.dpdns.org";
  const senderName = process.env.BREVO_SENDER_NAME || "Spark Stack Academy";
  if (!apiKey) throw new Error("BREVO_API_KEY is not configured.");
  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "accept": "application/json", "api-key": apiKey, "content-type": "application/json" },
    body: JSON.stringify({
      sender: { name: senderName, email: senderEmail },
      to: [{ email: row.recipient_email }],
      subject: row.subject,
      htmlContent: row.html_body,
      textContent: row.text_body,
    }),
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`Brevo delivery failed (${response.status}): ${body.slice(0, 300)}`);
  }
  const result = await response.json().catch(() => ({})) as { messageId?: string };
  return result.messageId || null;
}

export async function queueAcademyEmail(input: QueueEmailInput) {
  const category = input.category || "transactional";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.to) || input.subject.length > 180) {
    throw new Error("Invalid Academy email recipient or subject.");
  }
  if (!(await preferenceAllows(input, category))) return { status: "skipped_preference" as const };
  const db = createSupabaseAdminClient();
  const { data, error } = await db.from("email_outbox").insert({
    recipient_email: input.to.trim().toLowerCase(),
    recipient_profile_id: input.profileId || null,
    firebase_uid: input.firebaseUid || null,
    category,
    subject: input.subject,
    html_body: input.html,
    text_body: input.text,
    dedupe_key: input.dedupeKey || null,
    status: "pending",
    next_attempt_at: new Date().toISOString(),
  }).select("id,recipient_email,subject,html_body,text_body").single();
  if (error) {
    if (error.code === "23505" && input.dedupeKey) return { status: "duplicate" as const };
    throw error;
  }
  try {
    const messageId = await deliver(data);
    const { error: updateError } = await db.from("email_outbox").update({
      status: "sent", provider_message_id: messageId, sent_at: new Date().toISOString(),
      attempts: 1, last_error: null,
    }).eq("id", data.id);
    if (updateError) throw updateError;
    return { status: "sent" as const };
  } catch (error) {
    const attempts = 1;
    await db.from("email_outbox").update({
      status: "pending", attempts, last_error: error instanceof Error ? error.message.slice(0, 500) : "Delivery failed.",
      next_attempt_at: new Date(Date.now() + 60_000).toISOString(),
    }).eq("id", data.id);
    console.error("Academy email queued for retry:", error instanceof Error ? error.message : "Unknown delivery error");
    return { status: "queued" as const };
  }
}

export async function deliverClaimedAcademyEmail(row: {
  id: string; recipient_email: string; subject: string; html_body: string; text_body: string; attempts: number;
}) {
  const db = createSupabaseAdminClient();
  try {
    const messageId = await deliver(row);
    const { error } = await db.from("email_outbox").update({
      status: "sent", provider_message_id: messageId, sent_at: new Date().toISOString(),
      attempts: row.attempts + 1, last_error: null,
    }).eq("id", row.id);
    if (error) throw error;
    return true;
  } catch (error) {
    const attempts = row.attempts + 1;
    const terminal = attempts >= 6;
    const delayMinutes = Math.min(60, 2 ** attempts);
    await db.from("email_outbox").update({
      status: terminal ? "failed" : "pending", attempts,
      last_error: error instanceof Error ? error.message.slice(0, 500) : "Delivery failed.",
      next_attempt_at: new Date(Date.now() + delayMinutes * 60_000).toISOString(),
    }).eq("id", row.id);
    return false;
  }
}
