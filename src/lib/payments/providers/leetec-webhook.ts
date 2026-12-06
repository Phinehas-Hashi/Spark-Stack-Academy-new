import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

const MAX_WEBHOOK_BYTES = 64 * 1024;
const DELIVERY_ID_PATTERN = /^[A-Za-z0-9._:-]{8,160}$/;
const EVENT_NAME_PATTERN = /^payment\.[a-z][a-z0-9_]{1,40}$/;

export type LeeTecWebhookEvent = {
  id: string;
  event: string;
  createdAt: string;
  data: {
    transactionId: number;
    checkoutRequestId: string;
    accountReference: string;
    amount: number;
    status: "SUCCESS" | "FAILED" | "CANCELLED" | "MANUAL_REVIEW" | string;
    mpesaReceipt?: string | null;
    [key: string]: unknown;
  };
};

/**
 * Verifies the exact raw JSON bytes before parsing. The secret is configured
 * in the LeeTec workspace and must never be exposed to browser code.
 */
export function verifyLeeTecWebhookSignature(input: {
  rawBody: Buffer;
  suppliedSignature: string | null;
  secret: string | undefined;
}) {
  const { rawBody, suppliedSignature, secret } = input;
  if (!secret || !suppliedSignature || rawBody.length === 0 || rawBody.length > MAX_WEBHOOK_BYTES) {
    return false;
  }

  const expected = "sha256=" + createHmac("sha256", secret).update(rawBody).digest("hex");
  const supplied = Buffer.from(suppliedSignature, "utf8");
  const expectedBytes = Buffer.from(expected, "utf8");
  return supplied.length === expectedBytes.length && timingSafeEqual(supplied, expectedBytes);
}

/**
 * Parses and validates the documented LeeTec event envelope and its
 * delivery/event headers. This function does not persist or settle anything.
 */
export function parseLeeTecWebhookEvent(input: {
  rawBody: Buffer;
  deliveryId: string | null;
  eventName: string | null;
}): LeeTecWebhookEvent {
  const { rawBody, deliveryId, eventName } = input;
  if (rawBody.length === 0 || rawBody.length > MAX_WEBHOOK_BYTES) {
    throw new Error("LEETEC_WEBHOOK_INVALID_SIZE");
  }
  if (!deliveryId || !DELIVERY_ID_PATTERN.test(deliveryId) ||
      !eventName || !EVENT_NAME_PATTERN.test(eventName)) {
    throw new Error("LEETEC_WEBHOOK_INVALID_HEADERS");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody.toString("utf8"));
  } catch {
    throw new Error("LEETEC_WEBHOOK_INVALID_JSON");
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("LEETEC_WEBHOOK_INVALID_ENVELOPE");
  }

  const envelope = parsed as Record<string, unknown>;
  const data = envelope.data;
  if (envelope.id !== deliveryId || envelope.event !== eventName ||
      typeof envelope.createdAt !== "string" || !Number.isFinite(Date.parse(envelope.createdAt)) ||
      !data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("LEETEC_WEBHOOK_HEADER_MISMATCH");
  }

  const payment = data as Record<string, unknown>;
  const eventStatus: Record<string, string> = {
    "payment.success": "SUCCESS",
    "payment.failed": "FAILED",
    "payment.cancelled": "CANCELLED",
    "payment.manual_review": "MANUAL_REVIEW",
  };
  if (!Object.prototype.hasOwnProperty.call(eventStatus, eventName) ||
      payment.status !== eventStatus[eventName]) {
    throw new Error("LEETEC_WEBHOOK_EVENT_STATUS_MISMATCH");
  }

  if (!Number.isSafeInteger(payment.transactionId) || Number(payment.transactionId) < 1 ||
      typeof payment.checkoutRequestId !== "string" || payment.checkoutRequestId.length < 8 ||
      payment.checkoutRequestId.length > 128 ||
      typeof payment.accountReference !== "string" || payment.accountReference.length < 1 ||
      payment.accountReference.length > 128 ||
      typeof payment.amount !== "number" || !Number.isFinite(payment.amount) || payment.amount <= 0 ||
      typeof payment.status !== "string") {
    throw new Error("LEETEC_WEBHOOK_INVALID_PAYMENT_DATA");
  }

  if (eventName === "payment.success" &&
      (payment.status !== "SUCCESS" || typeof payment.mpesaReceipt !== "string" ||
       payment.mpesaReceipt.trim().length < 5 || payment.mpesaReceipt.length > 64)) {
    throw new Error("LEETEC_WEBHOOK_SUCCESS_EVIDENCE_MISSING");
  }

  return {
    id: envelope.id as string,
    event: envelope.event as string,
    createdAt: envelope.createdAt as string,
    data: payment as LeeTecWebhookEvent["data"],
  };
}
