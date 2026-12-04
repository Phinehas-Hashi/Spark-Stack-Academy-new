import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { verifyFirebaseIdToken } from "@/lib/firebase/admin";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

type AcceptanceBody = {
  idToken?: string;
  token?: string;
  fullName?: string;
  country?: string;
  region?: string;
  acceptedTerms?: boolean;
  acceptedPrivacy?: boolean;
};

export async function POST(request: Request) {
  let body: AcceptanceBody;
  try {
    body = await request.json() as AcceptanceBody;
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const token = body.token ?? "";
  const fullName = (body.fullName ?? "").trim().replace(/\s+/g, " ");
  const country = (body.country ?? "").trim();
  const region = (body.region ?? "").trim().replace(/\s+/g, " ");
  if (!body.idToken || token.length < 32 || token.length > 200) {
    return NextResponse.json({ error: "A valid private administrator invitation is required." }, { status: 400 });
  }
  if (fullName.length < 2 || fullName.length > 100 || country.length < 2 || country.length > 80 || region.length < 2 || region.length > 100) {
    return NextResponse.json({ error: "Complete your name, country and region before activating the account." }, { status: 400 });
  }
  if (body.acceptedTerms !== true || body.acceptedPrivacy !== true) {
    return NextResponse.json({ error: "You must accept the Terms and Conditions and Privacy Policy." }, { status: 400 });
  }

  try {
    const identity = await verifyFirebaseIdToken(body.idToken);
    const email = identity.email?.trim().toLowerCase();
    if (!identity.uid || !email || identity.email_verified !== true) {
      return NextResponse.json({ error: "Verify the invited email address before activating administrator access." }, { status: 403 });
    }

    const tokenHash = createHash("sha256").update(token).digest("hex");
    const db = createSupabaseAdminClient();
    const { data, error } = await db.rpc("accept_admin_invitation", {
      p_token_hash: tokenHash,
      p_firebase_uid: identity.uid,
      p_email: email,
      p_full_name: fullName,
      p_country: country,
      p_region: region,
      p_terms_accepted: body.acceptedTerms,
      p_privacy_accepted: body.acceptedPrivacy,
    });
    if (error) {
      const message = error.message ?? "";
      if (message.includes("ADMIN_INVITATION_INVALID")) {
        return NextResponse.json({ error: "This invitation is invalid, expired, revoked or already used. Ask the Founder for a new invitation." }, { status: 410 });
      }
      if (message.includes("ACADEMY_PROFILE_ALREADY_EXISTS")) {
        return NextResponse.json({ error: "This email or Firebase account is already linked to an Academy profile. Contact the Founder for assistance." }, { status: 409 });
      }
      if (message.includes("INVALID_ADMIN_PROFILE")) {
        return NextResponse.json({ error: "Check your profile details and required agreements." }, { status: 400 });
      }
      throw error;
    }
    return NextResponse.json({ ok: true, profile: data, message: "Administrator account created and activated. Your private staff session is being established." }, { status: 201 });
  } catch (error) {
    console.error("Administrator invitation provisioning failed:", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json({ error: "Administrator account setup could not be completed. Verify your invitation and email, then try again." }, { status: 401 });
  }
}
