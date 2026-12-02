import { NextRequest, NextResponse } from "next/server";
import { verifyFirebaseIdToken } from "@/lib/firebase/admin";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as { idToken?: string; fullName?: string };
    if (!body.idToken || typeof body.fullName !== "string") {
      return NextResponse.json({ error: "Missing registration details." }, { status: 400 });
    }

    const fullName = body.fullName.trim().replace(/\s+/g, " ");
    if (fullName.length < 2 || fullName.length > 100) {
      return NextResponse.json({ error: "Enter a valid full name." }, { status: 400 });
    }

    const identity = await verifyFirebaseIdToken(body.idToken);
    const email = identity.email?.trim().toLowerCase();
    if (!email) {
      return NextResponse.json({ error: "A valid email address is required." }, { status: 400 });
    }

    const db = createSupabaseAdminClient();
    const { data: existing, error: lookupError } = await db
      .from("profiles")
      .select("id")
      .eq("firebase_uid", identity.uid)
      .maybeSingle();

    if (lookupError) {
      console.error("Registration profile lookup failed:", lookupError.message);
      return NextResponse.json({ error: "We could not verify your Academy profile. Please try again." }, { status: 503 });
    }
    if (existing) {
      return NextResponse.json({ error: "An Academy profile already exists. Please sign in instead." }, { status: 409 });
    }

    const { error: insertError } = await db.from("profiles").insert({
      firebase_uid: identity.uid,
      email,
      full_name: fullName,
      role: "student",
      account_status: "active",
    });

    if (insertError) {
      console.error("Registration profile creation failed:", insertError.message);
      return NextResponse.json({ error: "Your student profile could not be created. Please try again." }, { status: 503 });
    }

    return NextResponse.json({ ok: true, role: "student", accountStatus: "active" }, { status: 201 });
  } catch (error) {
    console.error("Registration request failed:", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json({ error: "Registration could not be completed. Check your details and try again." }, { status: 400 });
  }
}
