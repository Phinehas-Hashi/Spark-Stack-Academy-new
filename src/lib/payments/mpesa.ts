import "server-only";

type DarajaEnvironment = "sandbox" | "production";
type ProviderError = { errorCode?: string; errorMessage?: string; requestId?: string };
type OAuthBody = ProviderError & { access_token?: string };
type StkQueryBody = ProviderError & {
  ResponseCode?: string;
  ResponseDescription?: string;
  CheckoutRequestID?: string;
  ResultCode?: string | number;
  ResultDesc?: string;
};
export type MpesaStkPushResponse = ProviderError & {
  ResponseCode?: string;
  ResponseDescription?: string;
  CustomerMessage?: string;
  MerchantRequestID?: string;
  CheckoutRequestID?: string;
};

function getConfig() {
  const environment = process.env.MPESA_ENVIRONMENT || "sandbox";
  const consumerKey = process.env.MPESA_CONSUMER_KEY;
  const consumerSecret = process.env.MPESA_CONSUMER_SECRET;
  const shortcode = process.env.MPESA_SHORTCODE;
  const passkey = process.env.MPESA_PASSKEY;
  const callbackUrl = process.env.MPESA_CALLBACK_URL;
  const callbackToken = process.env.MPESA_CALLBACK_TOKEN;

  if (environment !== "sandbox" && environment !== "production") {
    throw new Error("MPESA_INVALID_ENVIRONMENT");
  }
  if (!consumerKey || !consumerSecret || !shortcode || !passkey || !callbackUrl || !callbackToken) {
    throw new Error("MPESA_CONFIGURATION_MISSING");
  }

  let callback: URL;
  try {
    callback = new URL(callbackUrl);
  } catch {
    throw new Error("MPESA_CALLBACK_URL_INVALID");
  }
  if (callback.protocol !== "https:") throw new Error("MPESA_CALLBACK_MUST_USE_HTTPS");
  callback.searchParams.set("token", callbackToken);

  return {
    environment: environment as DarajaEnvironment,
    baseUrl: environment === "production" ? "https://api.safaricom.co.ke" : "https://sandbox.safaricom.co.ke",
    consumerKey,
    consumerSecret,
    shortcode,
    passkey,
    callbackUrl: callback.toString(),
    transactionType: process.env.MPESA_TRANSACTION_TYPE === "CustomerBuyGoodsOnline"
      ? "CustomerBuyGoodsOnline"
      : "CustomerPayBillOnline",
  };
}

export function normalizeKenyanPhone(input: string) {
  let phone = input.trim().replace(/[\s()+-]/g, "");
  if (phone.startsWith("0")) phone = "254" + phone.slice(1);
  if (phone.startsWith("7") || phone.startsWith("1")) phone = "254" + phone;
  if (!/^254[17]\d{8}$/.test(phone)) throw new Error("INVALID_MPESA_PHONE");
  return phone;
}

function nairobiTimestamp() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return values.year + values.month + values.day + values.hour + values.minute + values.second;
}

async function readJson<T>(response: Response): Promise<T> {
  const raw = await response.text();
  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new Error("MPESA_INVALID_PROVIDER_RESPONSE");
  }
}

async function getAccessToken(cfg: ReturnType<typeof getConfig>) {
  const credentials = Buffer.from(cfg.consumerKey + ":" + cfg.consumerSecret).toString("base64");
  const response = await fetch(cfg.baseUrl + "/oauth/v1/generate?grant_type=client_credentials", {
    headers: { Authorization: "Basic " + credentials },
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  const body = await readJson<OAuthBody>(response);
  if (!response.ok || !body.access_token) {
    console.error("M-Pesa OAuth request failed", {
      environment: cfg.environment,
      httpStatus: response.status,
      errorCode: body.errorCode ?? null,
    });
    throw new Error("MPESA_OAUTH_FAILED");
  }
  return body.access_token;
}

export async function queryMpesaStk(checkoutRequestId: string) {
  const normalizedId = checkoutRequestId.trim();
  if (!/^ws_CO_[A-Za-z0-9]+$/.test(normalizedId)) {
    throw new Error("MPESA_INVALID_CHECKOUT_REFERENCE");
  }

  const cfg = getConfig();
  const timestamp = nairobiTimestamp();
  const password = Buffer.from(cfg.shortcode + cfg.passkey + timestamp).toString("base64");
  const accessToken = await getAccessToken(cfg);

  const response = await fetch(cfg.baseUrl + "/mpesa/stkpushquery/v1/query", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + accessToken,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
    body: JSON.stringify({
      BusinessShortCode: cfg.shortcode,
      Password: password,
      Timestamp: timestamp,
      CheckoutRequestID: normalizedId,
    }),
  });

  const body = await readJson<StkQueryBody>(response);
  if (!response.ok || body.ResponseCode !== "0") {
    console.error("M-Pesa STK query rejected", {
      environment: cfg.environment,
      httpStatus: response.status,
      responseCode: body.ResponseCode ?? body.errorCode ?? null,
      checkoutRequestId: normalizedId,
    });
    throw new Error("MPESA_STK_QUERY_FAILED");
  }

  return body;
}

export async function initiateMpesaStk(input: {
  phone: string;
  amountKes: number;
  accountReference: string;
  transactionDesc?: string;
}) {
  if (!Number.isSafeInteger(input.amountKes) || input.amountKes < 1) {
    throw new Error("MPESA_INVALID_AMOUNT");
  }
  const phone = normalizeKenyanPhone(input.phone);
  const cfg = getConfig();
  const timestamp = nairobiTimestamp();
  const password = Buffer.from(cfg.shortcode + cfg.passkey + timestamp).toString("base64");
  const accessToken = await getAccessToken(cfg);

  let response: Response;
  let body: MpesaStkPushResponse;
  try {
    response = await fetch(cfg.baseUrl + "/mpesa/stkpush/v1/processrequest", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + accessToken,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(25000),
      body: JSON.stringify({
        BusinessShortCode: cfg.shortcode,
        Password: password,
        Timestamp: timestamp,
        TransactionType: cfg.transactionType,
        Amount: input.amountKes,
        PartyA: phone,
        PartyB: cfg.shortcode,
        PhoneNumber: phone,
        CallBackURL: cfg.callbackUrl,
        AccountReference: input.accountReference.trim().slice(0, 12),
        TransactionDesc: (input.transactionDesc || "SSA Course").trim().slice(0, 13),
      }),
    });
    body = await readJson<MpesaStkPushResponse>(response);
  } catch {
    // A timeout, network interruption, or malformed provider response does
    // not prove the STK request was rejected. Callers must hold the attempt.
    throw new Error("MPESA_SUBMISSION_UNKNOWN");
  }
  if (body.ResponseCode === "0" && (!response.ok || !body.CheckoutRequestID)) {
    console.error("M-Pesa returned an incomplete acceptance response", {
      environment: cfg.environment,
      httpStatus: response.status,
      merchantRequestId: body.MerchantRequestID ?? null,
    });
    throw new Error("MPESA_SUBMISSION_UNKNOWN");
  }
  if (!response.ok || body.ResponseCode !== "0") {
    console.error("M-Pesa STK request rejected", {
      environment: cfg.environment,
      httpStatus: response.status,
      responseCode: body.ResponseCode ?? body.errorCode ?? null,
      merchantRequestId: body.MerchantRequestID ?? null,
    });
    throw new Error("MPESA_STK_REQUEST_REJECTED");
  }

  console.info("M-Pesa STK request accepted by Daraja", {
    environment: cfg.environment,
    merchantRequestId: body.MerchantRequestID ?? null,
    checkoutRequestId: body.CheckoutRequestID,
  });
  return body;
}
