export const XDIGITEX_CENTRAL_PAYLINK =
  "https://pay.xdigitex.space/pay/QFYr3S8sbV";

export function getXdigitexCentralPaylink() {
  const url = new URL(XDIGITEX_CENTRAL_PAYLINK);
  if (url.protocol !== "https:" || url.hostname !== "pay.xdigitex.space" || !url.pathname.startsWith("/pay/")) {
    throw new Error("XDIGITEX_PAYLINK_CONFIGURATION_INVALID");
  }
  return url.toString();
}

// Central Pay Link is the default collection route for Academy-owned purchases.
// Set XDIGITEX_CENTRAL_PAYLINK_ONLY=false only for an explicitly approved legacy fallback.
export const XDIGITEX_CENTRAL_PAYLINK_ONLY = process.env.XDIGITEX_CENTRAL_PAYLINK_ONLY !== "false";
