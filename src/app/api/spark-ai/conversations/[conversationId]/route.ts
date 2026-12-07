import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getSparkAIPortal, getSparkAIErrorStatus } from "@/lib/spark-ai/server";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ conversationId: string }> }) {
  try {
    const { profile } = await requireAcademyUser();
    const portal = getSparkAIPortal(profile.role);
    if (!portal) return NextResponse.json({ error: "Your account cannot access Spark AI." }, { status: 403 });
    const { conversationId } = await context.params;
    if (!/^[0-9a-f-]{36}$/i.test(conversationId)) return NextResponse.json({ error: "Invalid conversation." }, { status: 400 });
    const db = createSupabaseAdminClient();
    const { data: conversation, error: conversationError } = await db.from("spark_ai_conversations")
      .select("id,portal,title,context,status,created_at,updated_at,last_message_at")
      .eq("id", conversationId).eq("profile_id", profile.id).eq("portal", portal).eq("status", "active").maybeSingle();
    if (conversationError) throw conversationError;
    if (!conversation) return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
    const savedContext = conversation.context && typeof conversation.context === "object" ? conversation.context as Record<string, unknown> : {};
    const institutionId = typeof savedContext.institutionId === "string" ? savedContext.institutionId : "";
    if (portal === "institution" && institutionId) {
      const [{ data: membership }, { data: owned }] = await Promise.all([
        db.from("institution_members").select("institution_id").eq("profile_id", profile.id).eq("institution_id", institutionId).eq("status", "active").maybeSingle(),
        db.from("institutions").select("id").eq("id", institutionId).eq("created_by", profile.id).maybeSingle(),
      ]);
      if (!membership && !owned) return NextResponse.json({ error: "Your access to this institution workspace has changed." }, { status: 403 });
    }
    const { data: messages, error } = await db.from("spark_ai_messages")
      .select("id,role,content,model,created_at").eq("conversation_id", conversationId)
      .eq("profile_id", profile.id).order("created_at", { ascending: true }).limit(100);
    if (error) throw error;
    return NextResponse.json({ conversation, messages: messages ?? [] });
  } catch (error) {
    console.error("Spark AI conversation history failed", error);
    return NextResponse.json({ error: "Unable to load this conversation." }, { status: getSparkAIErrorStatus(error) });
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ conversationId: string }> }) {
  try {
    const { profile } = await requireAcademyUser();
    const portal = getSparkAIPortal(profile.role);
    if (!portal) return NextResponse.json({ error: "Your account cannot access Spark AI." }, { status: 403 });
    const { conversationId } = await context.params;
    if (!/^[0-9a-f-]{36}$/i.test(conversationId)) return NextResponse.json({ error: "Invalid conversation." }, { status: 400 });
    const db = createSupabaseAdminClient();
    const { data, error } = await db.from("spark_ai_conversations").delete()
      .eq("id", conversationId).eq("profile_id", profile.id).eq("portal", portal).select("id").maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("Spark AI conversation deletion failed", error);
    return NextResponse.json({ error: "Unable to delete this conversation." }, { status: getSparkAIErrorStatus(error) });
  }
}
