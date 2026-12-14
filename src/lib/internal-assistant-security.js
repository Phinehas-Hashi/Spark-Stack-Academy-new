import { timingSafeEqual } from "node:crypto";

export function isAuthorized(headers, expected = process.env.SPARK_ASSISTANT_INTERNAL_TOKEN ?? "") {
  if (typeof expected !== "string" || expected.length < 32) return false;
  const supplied = headers.get("authorization") ?? "";
  const match = /^Bearer ([A-Za-z0-9._~+/-]+=*)$/.exec(supplied);
  if (!match || match[1].length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(match[1]), Buffer.from(expected));
}

export async function readBoundedBody(request, maxBytes = 4096) {
  const reader = request.body?.getReader();
  if (!reader) return "";
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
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

export function parseAssistantQuery(rawBody) {
  let body;
  try { body = JSON.parse(rawBody); } catch { return null; }
  if (!body || typeof body !== "object" || Array.isArray(body) ||
      typeof body.query !== "string" || body.query.trim().length < 2 ||
      body.query.length > 500) return null;
  return { query: body.query.trim() };
}
