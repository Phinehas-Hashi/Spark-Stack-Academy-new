import test from "node:test";
import assert from "node:assert/strict";
import { isAuthorized, readBoundedBody, parseAssistantQuery } from "../src/lib/internal-assistant-security.mjs";

const token = "a".repeat(48);
const headers = (value) => new Headers(value ? { authorization: value } : {});

test("accepts the exact configured bearer token", () => {
  assert.equal(isAuthorized(headers(`Bearer ${token}`), token), true);
});
test("rejects missing, wrong, malformed and weak credentials", () => {
  assert.equal(isAuthorized(headers(), token), false);
  assert.equal(isAuthorized(headers("Bearer wrong"), token), false);
  assert.equal(isAuthorized(headers(`Basic ${token}`), token), false);
  assert.equal(isAuthorized(headers(`Bearer ${token}`), "short"), false);
});
test("rejects malformed and invalid search payloads", () => {
  for (const raw of ["{", "null", "[]", "{}", '{"query":1}', '{"query":"x"}', JSON.stringify({query:"x".repeat(501)})]) {
    assert.equal(parseAssistantQuery(raw), null);
  }
  assert.deepEqual(parseAssistantQuery('{"query":"  course access  "}'), {query:"course access"});
});
test("accepts a body at the limit and rejects one over the limit", async () => {
  const exact = "x".repeat(4096);
  assert.equal(await readBoundedBody(new Request("https://local.test", {method:"POST", body:exact})), exact);
  assert.equal(await readBoundedBody(new Request("https://local.test", {method:"POST", body:"x".repeat(4097)})), null);
});
