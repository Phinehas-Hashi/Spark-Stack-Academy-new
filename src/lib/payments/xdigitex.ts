import "server-only";

const DEFAULT_BASE_URL = "https://pay.xdigitex.space/api";

export type XdigitexGateway = "card" | "mobile";
export type XdigitexPaymentStatus = "pending" | "processing" | "completed" | "failed";

type XdigitexInitiateResponse = {
  success?: boolean;
  reference?: string;
  gateway?: string;
  payment_method?: string;
  amount?: number;
  fee?: number;
  net_amount?: number;
  fee_percent?: number;
  charge_amount?: number;
  charge_currency?: string;
  redirect_url?: string;
  country?: string;
  provider?: string;
  provider_name?: string;
  currency?: string;
  message?: string;
  [key: string]: unknown;
};

type XdigitexStatusResponse = {
  reference?: string;
  status?: string;
  amount?: number;
  fee?: number;
  net_amount?: number;
  currency?: string;
  gateway?: string;
  payment_method?: string;
  updated_at?: string;
  [key: string]: unknown;
};

function config() {
  const apiKey = process.env.XDIGITEX_API_KEY;
  const baseUrl = (process.env.XDIGITEX_API_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, "");
  if (!apiKey) throw new Error("XDIGITEX_CONFIGURATION_MISSING");
  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new Error("XDIGITEX_BASE_URL_INVALID");
  }
  if (parsed.protocol !== "https:") throw new Error("XDIGITEX_HTTPS_REQUIRED");
  return { apiKey, baseUrl };
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const cfg = config();
  let response: Response;
  try {
    response = await fetch(cfg.baseUrl + path, {
      ...init,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "X-API-Key": cfg.apiKey,
        ...init?.headers,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new Error("XDIGITEX_NETWORK_UNAVAILABLE");
  }
  const raw = await response.text();
  let body: unknown;
  try {
    body = raw ? JSON.parse(raw) : {};
  } catch {
    throw new Error("XDIGITEX_INVALID_RESPONSE");
  }
  if (!response.ok) {
    console.error("Xdigitex API request rejected", {
      path,
      httpStatus: response.status,
    });
    throw new Error("XDIGITEX_REQUEST_REJECTED");
  }
  return body as T;
}

export async function initiateXdigitexPayment(input: {
  amount: number;
  currency: string;
  gateway: XdigitexGateway;
  email: string;
  phone?: string;
  firstName: string;
  lastName: string;
  description: string;
  callbackUrl: string;
  webhookUrl: string;
}) {
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error("XDIGITEX_INVALID_AMOUNT");
  }
  if (input.gateway === "mobile" && !input.phone) {
    throw new Error("XDIGITEX_PHONE_REQUIRED");
  }
  for (const value of [input.callbackUrl, input.webhookUrl]) {
    const url = new URL(value);
    if (url.protocol !== "https:") throw new Error("XDIGITEX_CALLBACK_HTTPS_REQUIRED");
  }

  const body = await requestJson<XdigitexInitiateResponse>("/payments/initiate", {
    method: "POST",
    body: JSON.stringify({
      amount: input.amount,
      currency: input.currency,
      gateway: input.gateway,
      email: input.email,
      ...(input.phone ? { phone: input.phone } : {}),
      first_name: input.firstName,
      last_name: input.lastName,
      description: input.description.slice(0, 180),
      callback_url: input.callbackUrl,
      webhook_url: input.webhookUrl,
    }),
  });

  if (body.success !== true || typeof body.reference !== "string" || !body.reference.trim()) {
    throw new Error("XDIGITEX_INITIATION_UNCONFIRMED");
  }
  if (input.gateway === "card" && (typeof body.redirect_url !== "string" || !body.redirect_url.startsWith("https://"))) {
    throw new Error("XDIGITEX_CHECKOUT_URL_INVALID");
  }
  return { ...body, reference: body.reference };
}

export async function getXdigitexPaymentStatus(reference: string) {
  const normalized = reference.trim();
  if (!/^[A-Za-z0-9_-]{4,100}$/.test(normalized)) {
    throw new Error("XDIGITEX_INVALID_REFERENCE");
  }
  const result = await requestJson<XdigitexStatusResponse>(
    "/payments/" + encodeURIComponent(normalized) + "/status",
    { method: "GET" },
  );
  const status = String(result.status || "").toLowerCase();
  if (!["pending", "processing", "completed", "failed"].includes(status)) {
    throw new Error("XDIGITEX_UNKNOWN_PAYMENT_STATUS");
  }
  if (result.reference !== normalized) {
    throw new Error("XDIGITEX_REFERENCE_MISMATCH");
  }
  return { ...result, status: status as XdigitexPaymentStatus };
}
