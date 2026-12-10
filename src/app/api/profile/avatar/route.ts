import { NextResponse } from "next/server";
import { requireAcademyUser } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const MAX_FILE_BYTES = 999_999;
const MAX_REQUEST_BYTES = 1_100_000;

async function readBoundedBody(request: Request, limit: number): Promise<Uint8Array> {
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel();
        throw new RangeError("Request body exceeds limit");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

function valid(bytes: Uint8Array, type: string) {
  if (type === "image/jpeg") return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (type === "image/png") return bytes.slice(0, 8).join(",") === "137,80,78,71,13,10,26,10";
  if (type === "image/webp") {
    return String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
      String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  }
  return false;
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  let profile: { id: string };
  try {
    ({ profile } = await requireAcademyUser(["student", "instructor"]));
  } catch {
    return NextResponse.redirect(new URL("/login", request.url), 303);
  }

  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > MAX_REQUEST_BYTES) {
    return NextResponse.json({ error: "Avatar upload is too large." }, { status: 413 });
  }

  let returnPath = "/student/profile";
  try {
    const referer = request.headers.get("referer");
    if (referer) {
      const parsed = new URL(referer);
      if (parsed.origin === new URL(request.url).origin && parsed.pathname === "/instructor/profile") {
        returnPath = "/instructor/profile";
      }
    }
  } catch {
    // Ignore malformed or cross-origin referrers and use the safe default.
  }
  const back = new URL(returnPath, request.url);

  try {
    const rawBody = await readBoundedBody(request, MAX_REQUEST_BYTES);
    const requestBody = new ArrayBuffer(rawBody.byteLength);
    new Uint8Array(requestBody).set(rawBody);
    const boundedRequest = new Request(request.url, {
      method: "POST",
      headers: request.headers,
      body: requestBody,
    });
    const form = await boundedRequest.formData();
    const file = form.get("avatar");
    if (!(file instanceof File) || file.size <= 0 || file.size > MAX_FILE_BYTES ||
        !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      back.searchParams.set("error", "avatar-file");
      return NextResponse.redirect(back, 303);
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!valid(bytes, file.type)) {
      back.searchParams.set("error", "avatar-file");
      return NextResponse.redirect(back, 303);
    }

    const extension = file.type === "image/jpeg" ? "jpg" : file.type === "image/png" ? "png" : "webp";
    const path = profile.id + "/" + crypto.randomUUID() + "." + extension;
    const db = createSupabaseAdminClient();
    const { error: uploadError } = await db.storage.from("profile-avatars").upload(path, bytes, {
      contentType: file.type, cacheControl: "3600", upsert: false,
    });
    if (uploadError) throw uploadError;

    const { data } = db.storage.from("profile-avatars").getPublicUrl(path);
    const { error } = await db.from("profiles").update({
      avatar_url: data.publicUrl, updated_at: new Date().toISOString(),
    }).eq("id", profile.id);
    if (error) {
      await db.storage.from("profile-avatars").remove([path]);
      throw error;
    }
    back.searchParams.set("avatar", "1");
    return NextResponse.redirect(back, 303);
  } catch (error) {
    if (error instanceof RangeError) {
      return NextResponse.json({ error: "Avatar upload is too large." }, { status: 413 });
    }
    back.searchParams.set("error", "avatar-upload");
    return NextResponse.redirect(back, 303);
  }
}
