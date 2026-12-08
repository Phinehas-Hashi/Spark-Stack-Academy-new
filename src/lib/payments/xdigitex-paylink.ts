export const XDIGITEX_CENTRAL_PAYLINK =
  "https://pay.xdigitex.space/pay/QFYr3S8sbV";

export function getXdigitexCentralPaylink() {
  const url = new URL(XDIGITEX_CENTRAL_PAYLINK);
  if (url.protocol !== "https:" || url.hostname !== "pay.xdigitex.space" || !url.pathname.startsWith("/pay/")) {
    throw new Error("XDIGITEX_PAYLINK_CONFIGURATION_INVALID");
  }
  return url.toString();
}
