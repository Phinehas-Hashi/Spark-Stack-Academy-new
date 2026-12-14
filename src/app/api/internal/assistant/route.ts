import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const knowledge = [
  { title: "Spark Stack Academy overview", summary: "Spark Stack Academy is a digital learning platform where students learn, connect, build, work, pay and launch. It supports students, instructors and institutions through dedicated learning and administration portals." },
  { title: "Learning and course access", summary: "Learners can explore the Academy catalogue, enrol in available courses and access course learning materials through their student portal. Course availability and account-specific enrolment status must be checked in the Academy." },
  { title: "Instructor and institution services", summary: "The Academy provides instructor and institution portals for course delivery and education operations. Application, verification and account decisions require an authenticated Academy workflow." },
  { title: "Certificates and verification", summary: "Certificate eligibility and certificate verification are handled by Academy records. Spark Assistant must direct personal certificate or enrolment lookups to a secure authenticated support flow." },
  { title: "Payments and billing support", summary: "Payment confirmation, billing disputes, refunds and account-specific payment records require human support. Never send payment credentials, PINs or one-time passwords to the assistant." }
];

function authorized(request: NextRequest) {
  const expected = process.env.SPARK_ASSISTANT_INTERNAL_TOKEN ?? "";
  if (expected.length < 32) return false;
  const supplied = request.headers.get("authorization") ?? "";
  const match = /^Bearer ([A-Za-z0-9._~+/-]+=*)$/.exec(supplied);
  if (!expected || !match || match[1].length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(match[1]), Buffer.from(expected));
}

function reject() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: NextRequest) {
  if (!authorized(request)) return reject();
  return NextResponse.json({ status: "ok", message: "Academy assistant integration is available." }, { headers: { "Cache-Control": "no-store" } });
}

async function readBoundedBody(request: NextRequest): Promise<string | null> {
  const reader = request.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > 4096) {
        try { await reader.cancel(); } catch { /* stream already closed */ }
        return null;
      }
      chunks.push(value);
    }
  } catch {
    return null;
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

export async function POST(request: NextRequest) {
  if (!authorized(request)) return reject();
  const rawBody = await readBoundedBody(request);
  if (rawBody === null) return NextResponse.json({ error: "Invalid search request." }, { status: 400 });
  let body: unknown;
  try { body = JSON.parse(rawBody); } catch { return NextResponse.json({ error: "Invalid search request." }, { status: 400 }); }
  if (!body || typeof body !== "object" || !("query" in body) || typeof body.query !== "string" || body.query.trim().length < 2 || body.query.length > 500) {
    return NextResponse.json({ error: "A search query between 2 and 500 characters is required." }, { status: 400 });
  }
  const terms = body.query.toLowerCase().split(/[^a-z0-9]+/).filter((term: string) => term.length > 1);
  const results = knowledge
    .map((item) => ({ ...item, score: terms.filter((term: string) => (item.title + " " + item.summary).toLowerCase().includes(term)).length }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 10)
    .map(({ title, summary }) => ({ title, summary }));
  return NextResponse.json({ results }, { headers: { "Cache-Control": "no-store" } });
}
