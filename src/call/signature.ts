import { createHmac, timingSafeEqual } from "node:crypto";

/** Validate X-Twilio-Signature so strangers can't trigger paid calls against our webhook. */
export function validSignature(token: string | undefined, url: string, params: Record<string, string>, header: string | undefined): boolean {
  if (!token) return process.env.NODE_ENV !== "production"; // allow unsigned only in local dev
  if (!header) return false;
  const data = url + Object.keys(params).sort().map((k) => k + params[k]).join("");
  const expected = createHmac("sha1", token).update(data).digest("base64");
  const a = Buffer.from(expected), b = Buffer.from(header);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Check the signature on the /relay WebSocket handshake. Twilio's docs say to use "the request URL"
 * but not whether that is wss:// or https://, so accept a valid signature over either.
 */
export const validRelaySignature = (token: string | undefined, host: string, path: string, header: string | undefined) =>
  ["wss", "https"].some((scheme) => validSignature(token, `${scheme}://${host}${path}`, {}, header));
