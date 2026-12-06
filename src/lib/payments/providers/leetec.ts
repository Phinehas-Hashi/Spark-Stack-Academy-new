import "server-only";

import { normalizeKenyanPhone } from "@/lib/payments/mpesa";

const DEFAULT_BASE_URL = "https://leetec.online";
const REQUEST_ID_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;
const FINAL_STATUSES = new Set(["SUCCESS", "FAILED", "CANCELLED", "MANUAL_REVIEW"]);

type LeeTecErrorBody = {
  code?: string;
  error?: string;
  message?: string;
  paymentRequestSent?: boolean | null;
  requestId?: string;
};

type LeeTecStkBody = {
  requestId?: string;
  checkoutRequestId?: string;
  CheckoutRequestID?: string;
  MerchantRequestID?: string;
  status?: string;
  requestRecorded?: boolean;
  requestOutcome?: "ACCEPTED" | "RECOVERED" | "UNKNOWN" | string;
  estimatedPlatformFee?: number;
  estimatedNetAmount?: number;
};

export type LeeTecPaymentStatus = {
  requestId: string;
  checkoutRequestId: string | null;
  status: "pending" | "succeeded" | "failed" | "cancelled" | "manual_review";
  final: boolean;
  receipt: string | null;
  amountKes: number | null;
  accountReference: string | null;
  raw: Record<string, unknown>;
};

export type LeeTecStkAcceptance = {
  requestId: string;
  checkoutRequestId: string | null;
  merchantRequestId: string | null;
  status: "pending";
  requestOutcome: "ACCEPTED" | "RECOVERED" | "UNKNOWN";
  estimatedPlatformFee: number | null;
  estimatedNetAmount: number | null;
  raw: LeeTecStkBody;
};

function getConfig() {
  const apiKey = process.env.LEETEC_API_KEY;
  const configuredBaseUrl = process.env.LEETEC_BASE_URL || DEFAULT_BASE_URL;

  if (!apiKey) throw new Error("LEETEC_CONFIGURATION_MISSING");

  let baseUrl: URL;
  try {
    baseUrl = new URL(configuredBaseUrl);
  } catch {
    throw new Error("LEETEC_BASE_URL_INVALID");
  }
  if (baseUrl.protocol !== "https:" || baseUrl.hostname !== "leetec.online") {
    throw new Error("LEETEC_BASE_URL_NOT_ALLOWED");
  }

  const payoutMethodId = process.env.LEETEC_PAYOUT_METHOD_ID;
  if (payoutMethodId && (!/^\d+$/.test(payoutMethodId) || Number(payoutMethodId) < 1)) {
    throw new Error("LEETEC_PAYOUT_METHOD_ID_INVALID");
  }

  return {
    apiKey,
    baseUrl: baseUrl.origin,
    payoutMethodId: payoutMethodId ? Number(payoutMethodId) : undefined,
  };
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  const raw = await response.text();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Provider error bodies are not guaranteed to be JSON.
  }
  throw new Error("LEETEC_INVALID_PROVIDER_RESPONSE");
}

function providerError(body: LeeTecErrorBody, status: number) {
  const code = body.code || "LEETEC_REQUEST_REJECTED";
  // Only an explicit false proves LeeTec did not send an STK prompt.
  // Missing/null/true must be treated as uncertain to prevent duplicate prompts.
  if (body.paymentRequestSent === false) return new Error(code);
  if (body.paymentRequestSent === null || body.paymentRequestSent === true || status >= 400) {
    return new Error("LEETEC_SUBMISSION_UNKNOWN");
  }
  return new Error("LEETEC_SUBMISSION_UNKNOWN");
}

/**
 * Initiate LeeTec STK Push using the Academy payment UUID as the stable
 * provider request ID. Retries must reuse this exact ID; never generate a
 * replacement ID for an uncertain request.
 */
export async function initiateLeeTecStk(input: {
  paymentId: string;
  phone: string;
  amountKes: number;
  accountReference: string;
}) : Promise<LeeTecStkAcceptance> {
  if (!REQUEST_ID_PATTERN.test(input.paymentId)) {
    throw new Error("LEETEC_INVALID_REQUEST_ID");
  }
  if (!Number.isSafeInteger(input.amountKes) || input.amountKes < 1 || input.amountKes > 1_500_000) {
    throw new Error("LEETEC_INVALID_AMOUNT");
  }

  const cfg = getConfig();
  const phoneNumber = normalizeKenyanPhone(input.phone);
  const accountReference = input.accountReference.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
  if (!accountReference) {
    throw new Error("LEETEC_INVALID_ACCOUNT_REFERENCE");
  }

  const requestBody = {
    phoneNumber,
    amount: input.amountKes,
    accountReference,
    requestId: input.paymentId,
    ...(cfg.payoutMethodId ? { tillId: cfg.payoutMethodId } : {}),
  };

  let response: Response;
  let body: Record<string, unknown>;
  try {
    response = await fetch(cfg.baseUrl + "/api/v1/stkpush", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + cfg.apiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
        "Idempotency-Key": input.paymentId,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
      body: JSON.stringify(requestBody),
    });
    body = await readJson(response);
  } catch (error) {
    if (error instanceof Error && error.message === "LEETEC_INVALID_PROVIDER_RESPONSE") {
      throw new Error("LEETEC_SUBMISSION_UNKNOWN");
    }
    throw new Error("LEETEC_SUBMISSION_UNKNOWN");
  }

  if (!response.ok) {
    throw providerError(body as LeeTecErrorBody, response.status);
  }

  const responseRequestId = String(body.requestId || "");
  const status = String(body.status || "").toUpperCase();
  const requestOutcome = String(body.requestOutcome || "UNKNOWN").toUpperCase();
  if (responseRequestId !== input.paymentId || status !== "PENDING" ||
      !["ACCEPTED", "RECOVERED", "UNKNOWN"].includes(requestOutcome)) {
    throw new Error("LEETEC_SUBMISSION_UNKNOWN");
  }

  return {
    requestId: responseRequestId,
    checkoutRequestId: typeof body.checkoutRequestId === "string"
      ? body.checkoutRequestId
      : typeof body.CheckoutRequestID === "string" ? body.CheckoutRequestID : null,
    merchantRequestId: typeof body.MerchantRequestID === "string" ? body.MerchantRequestID : null,
    status: "pending",
    requestOutcome: requestOutcome as LeeTecStkAcceptance["requestOutcome"],
    estimatedPlatformFee: typeof body.estimatedPlatformFee === "number" ? body.estimatedPlatformFee : null,
    estimatedNetAmount: typeof body.estimatedNetAmount === "number" ? body.estimatedNetAmount : null,
    raw: body as LeeTecStkBody,
  };
}

/**
 * Read LeeTec's durable request status. MANUAL_REVIEW deliberately maps to a
 * non-terminal internal state: it must not be treated as failure or retried.
 * A SUCCESS response is evidence for reconciliation only; this function
 * never settles an Academy order or grants course access.
 */
export async function queryLeeTecPayment(requestId: string): Promise<LeeTecPaymentStatus> {
  if (!REQUEST_ID_PATTERN.test(requestId)) {
    throw new Error("LEETEC_INVALID_REQUEST_ID");
  }

  const cfg = getConfig();
  const url = new URL(cfg.baseUrl + "/api/v1/transactions/status");
  url.searchParams.set("requestId", requestId);

  let response: Response;
  let body: Record<string, unknown>;
  try {
    response = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: "Bearer " + cfg.apiKey,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    body = await readJson(response);
  } catch {
    throw new Error("LEETEC_STATUS_UNAVAILABLE");
  }

  if (!response.ok) {
    const error = body as LeeTecErrorBody;
    throw new Error(error.code || "LEETEC_STATUS_UNAVAILABLE");
  }

  if (String(body.requestId || "") !== requestId) {
    throw new Error("LEETEC_STATUS_REFERENCE_MISMATCH");
  }

  const providerStatus = String(body.status || "").toUpperCase();
  if (providerStatus !== "PENDING" && !FINAL_STATUSES.has(providerStatus)) {
    throw new Error("LEETEC_UNKNOWN_PAYMENT_STATUS");
  }

  const providerFinal = body.final === true;
  const mappedStatus: LeeTecPaymentStatus["status"] = providerStatus === "MANUAL_REVIEW"
    ? "manual_review"
    : !providerFinal || providerStatus === "PENDING"
      ? "pending"
      : providerStatus === "SUCCESS"
        ? "succeeded"
        : providerStatus === "FAILED"
          ? "failed"
          : providerStatus === "CANCELLED"
            ? "cancelled"
            : "pending";

  const receipt = typeof body.mpesaReceipt === "string"
    ? body.mpesaReceipt
    : typeof body.receipt === "string" ? body.receipt : null;
  const amountValue = body.amount;
  const amountKes = typeof amountValue === "number" && Number.isFinite(amountValue)
    ? amountValue
    : null;

  return {
    requestId,
    checkoutRequestId: typeof body.checkoutRequestId === "string" ? body.checkoutRequestId : null,
    status: mappedStatus,
    final: providerFinal && mappedStatus !== "pending" && mappedStatus !== "manual_review",
    receipt,
    amountKes,
    accountReference: typeof body.accountReference === "string" ? body.accountReference : null,
    raw: body,
  };
}
