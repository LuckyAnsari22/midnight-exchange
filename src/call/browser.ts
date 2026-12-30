/**
 * Calls from a web page. Twilio's Voice JavaScript SDK needs an Access Token from us. The browser then rings
 * our TwiML app, whose voice address is the same /twiml a phone uses, with `From` set to `client:<identity>`.
 * Token format: https://www.twilio.com/docs/iam/access-tokens, read 2026-12-28. Not yet used on a live call.
 */
import { createHmac, randomBytes } from "node:crypto";

export interface BrowserKeys { accountSid: string; keySid: string; keySecret: string; appSid: string }
const NAMES = { accountSid: "TWILIO_ACCOUNT_SID", keySid: "TWILIO_API_KEY", keySecret: "TWILIO_API_SECRET", appSid: "TWILIO_APP_SID" } as const;

/** The four settings browser calls need, or null if any is missing. */
export function browserKeys(env: NodeJS.ProcessEnv): BrowserKeys | null {
  const { accountSid, keySid, keySecret, appSid } = Object.fromEntries(Object.entries(NAMES).map(([k, name]) => [k, env[name] ?? ""])) as unknown as BrowserKeys;
  return accountSid && keySid && keySecret && appSid ? { accountSid, keySid, keySecret, appSid } : null;
}
/** Settings that are missing while others are filled in. None at all is fine: the page then offers only the phone number. */
export function missingBrowserKeys(env: NodeJS.ProcessEnv): string[] {
  const missing = Object.values(NAMES).filter((name) => !env[name]);
  return missing.length < Object.keys(NAMES).length ? missing : [];
}

/** Long enough to press the button. Twilio allows up to 24 hours. */
export const TOKEN_SECONDS = 600;
const part = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");

/** A token that can only ring her. It can't receive calls or dial a number. */
export function accessToken(keys: BrowserKeys, identity: string, now = Date.now()): string {
  const iat = Math.floor(now / 1000);
  const body = [
    part({ typ: "JWT", alg: "HS256", cty: "twilio-fpa;v=1" }),
    part({
      jti: `${keys.keySid}-${randomBytes(8).toString("hex")}`, iss: keys.keySid, sub: keys.accountSid, iat, exp: iat + TOKEN_SECONDS,
      grants: { identity, voice: { outgoing: { application_sid: keys.appSid } } },
    }),
  ].join(".");
  return `${body}.${createHmac("sha256", keys.keySecret).update(body).digest("base64url")}`;
}

/** A random name for this browser, so she knows it when it calls again. It says nothing about the person. */
const COOKIE = "visitor", KEEP_SECONDS = 60 * 24 * 3600;
export function visitor(cookies: string | undefined): { id: string; cookie: string } {
  const known = new RegExp(`(?:^|;\\s*)${COOKIE}=([0-9a-f]{32})(?:;|$)`).exec(cookies ?? "")?.[1];
  const id = known ?? randomBytes(16).toString("hex");
  return { id, cookie: `${COOKIE}=${id}; Path=/; Max-Age=${KEEP_SECONDS}; HttpOnly; Secure; SameSite=Strict` };
}
/** Twilio allows only letters, digits and underscores here. */
export const identityOf = (id: string) => `visitor_${id}`;

/** A page names its call with random characters, so it can pick that call out of /live. Phones can't name theirs. */
export const callCode = (from: unknown, code: unknown): string | null =>
  typeof from === "string" && from.startsWith("client:") && typeof code === "string" && /^[0-9a-f]{16}$/.test(code) ? code : null;
