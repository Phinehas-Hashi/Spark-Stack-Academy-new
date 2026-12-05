import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type Context = { params: Promise<{ conversationId: string }> };

export async function GET(_request: Request, context: Context) {
  try {
    const { profile } = await requireAcademyUser(["student"]);
    const { conversationId } = await context.params;
    if (!UUID.test(conversationId)) return NextResponse.json({ error: "Invalid conversation." }, { status: 400 });
    const db = createSupabaseAdminClient();
    const { data: conversation, error } = await db.from("ai_conversations")
      .select("id,course_id,title,created_at,updated_at,expires_at")
      .eq("id", conversationId).eq("user_id", profile.id)
      .gt("expires_at", new Date().toISOString()).maybeSingle();
    if (error) throw error;
    if (!conversation) return NextResponse.json({ error: "Conversation not found or expired." }, { status: 404 });
    const { data: messages, error: messagesError } = await db.from("ai_messages")
      .select("id,role,content,sources,created_at")
      .eq("conversation_id", conversationId).order("created_at", { ascending: true }).limit(100);
    if (messagesError) throw messagesError;
    return NextResponse.json({ conversation, messages: messages ?? [] });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message === "FORBIDDEN" ? 403 : message === "UNAUTHENTICATED" || message === "ACCOUNT_NOT_ACTIVE" ? 401 : 500;
    return NextResponse.json({ error: status === 500 ? "Could not load this conversation." : "Your Academy session is not authorised." }, { status });
  }
}

export async function DELETE(_request: Request, context: Context) {
  try {
    const { profile } = await requireAcademyUser(["student"]);
    const { conversationId } = await context.params;
    if (!UUID.test(conversationId)) return NextResponse.json({ error: "Invalid conversation." }, { status: 400 });
    const db = createSupabaseAdminClient();
    const { data, error } = await db.from("ai_conversations").delete()
      .eq("id", conversationId).eq("user_id", profile.id).select("id").maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message === "FORBIDDEN" ? 403 : message === "UNAUTHENTICATED" || message === "ACCOUNT_NOT_ACTIVE" ? 401 : 500;
    return NextResponse.json({ error: status === 500 ? "Could not delete this conversation." : "Your Academy session is not authorised." }, { status });
  }
}
