import "server-only";

type DarajaEnvironment = "sandbox" | "production";

function config() {
  const environment = (process.env.MPESA_ENVIRONMENT || "sandbox") as DarajaEnvironment;
  const consumerKey = process.env.MPESA_CONSUMER_KEY;
  const consumerSecret = process.env.MPESA_CONSUMER_SECRET;
  const shortcode = process.env.MPESA_SHORTCODE;
  const passkey = process.env.MPESA_PASSKEY;
  const callbackUrl = process.env.MPESA_CALLBACK_URL;
  const callbackToken = process.env.MPESA_CALLBACK_TOKEN;

  if (!["sandbox", "production"].includes(environment) || !consumerKey || !consumerSecret ||
      !shortcode || !passkey || !callbackUrl || !callbackToken) {
    throw new Error("MPESA_CONFIGURATION_MISSING");
  }

  const callback = new URL(callbackUrl);
  if (callback.protocol !== "https:") throw new Error("MPESA_CALLBACK_MUST_USE_HTTPS");
  callback.searchParams.set("token", callbackToken);

  return {
    baseUrl: environment === "production" ? "https://api.safaricom.co.ke" : "https://sandbox.safaricom.co.ke",
    consumerKey, consumerSecret, shortcode, passkey,
    callbackUrl: callback.toString(),
    transactionType: process.env.MPESA_TRANSACTION_TYPE === "CustomerBuyGoodsOnline"
      ? "CustomerBuyGoodsOnline" : "CustomerPayBillOnline",
  };
}

export function normalizeKenyanPhone(input: string) {
  let phone = input.replace(/[\s()+-]/g, "");
  if (phone.startsWith("0")) phone = "254" + phone.slice(1);
  if (phone.startsWith("7") || phone.startsWith("1")) phone = "254" + phone;
  if (!/^254[17]\d{8}$/.test(phone)) throw new Error("INVALID_MPESA_PHONE");
  return phone;
}

function nairobiTimestamp() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Nairobi", year: "numeric", month: "2-digit",
    day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return values.year + values.month + values.day + values.hour + values.minute + values.second;
}

async function accessToken(cfg: ReturnType<typeof config>) {
  const credentials = Buffer.from(cfg.consumerKey + ":" + cfg.consumerSecret).toString("base64");
  const response = await fetch(cfg.baseUrl + "/oauth/v1/generate?grant_type=client_credentials", {
    headers: { Authorization: "Basic " + credentials },
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  const body = await response.json() as { access_token?: string; errorMessage?: string };
  if (!response.ok || !body.access_token) throw new Error("MPESA_OAUTH_FAILED");
  return body.access_token;
}

export async function initiateMpesaStk(input: {
  phone: string;
  amountKes: number;
  accountReference: string;
  transactionDesc?: string;
}) {
  const cfg = config();
  const timestamp = nairobiTimestamp();
  const password = Buffer.from(cfg.shortcode + cfg.passkey + timestamp).toString("base64");
  const token = await accessToken(cfg);
  const response = await fetch(cfg.baseUrl + "/mpesa/stkpush/v1/processrequest", {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
    body: JSON.stringify({
      BusinessShortCode: cfg.shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: cfg.transactionType,
      Amount: input.amountKes,
      PartyA: input.phone,
      PartyB: cfg.shortcode,
      PhoneNumber: input.phone,
      CallBackURL: cfg.callbackUrl,
      AccountReference: input.accountReference.slice(0, 12),
      TransactionDesc: (input.transactionDesc || "SSA Course").slice(0, 13),
    }),
  });
  const body = await response.json() as {
    ResponseCode?: string;
    ResponseDescription?: string;
    CustomerMessage?: string;
    MerchantRequestID?: string;
    CheckoutRequestID?: string;
    errorMessage?: string;
  };
  if (!response.ok || body.ResponseCode !== "0" || !body.CheckoutRequestID) {
    throw new Error(body.errorMessage || body.ResponseDescription || "MPESA_STK_REQUEST_FAILED");
  }
  return body;
}
