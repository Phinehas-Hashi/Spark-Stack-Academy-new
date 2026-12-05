import { NextResponse } from "next/server";
import { getFounderPortalSetting } from "@/lib/founder/portal-settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [studentRegistration, instructorApplications, institutionApplications, publicMarketplace] = await Promise.all([
      getFounderPortalSetting("studentRegistrationEnabled"),
      getFounderPortalSetting("instructorApplicationsEnabled"),
      getFounderPortalSetting("institutionApplicationsEnabled"),
      getFounderPortalSetting("publicMarketplaceEnabled"),
    ]);

    return NextResponse.json(
      { studentRegistration, instructorApplications, institutionApplications, publicMarketplace },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    console.error("Public portal availability lookup failed:", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json({ error: "Portal availability is temporarily unavailable." }, { status: 503 });
  }
}
