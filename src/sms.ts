/** Minimal Twilio SMS sender (REST via fetch, no SDK). Disabled unless fully configured. */
export interface SmsEnv { sid?: string; token?: string; from?: string; enabled?: string }

export const smsConfigured = (e: SmsEnv = envOf()) => e.enabled === "true" && !!(e.sid && e.token && e.from);

export const envOf = (): SmsEnv => ({
  sid: process.env.TWILIO_ACCOUNT_SID, token: process.env.TWILIO_AUTH_TOKEN,
  from: process.env.TWILIO_SMS_FROM, enabled: process.env.SMS_ENABLED,
});

/** Telegram text: short, in-world, no links. */
export const telegramBody = (text: string) => `TELEGRAM / HOLLOW REACH EXCHANGE\n${text.replace(/\s+/g, " ").trim().slice(0, 140)}`;

export async function sendTelegram(to: string, text: string, env: SmsEnv = envOf(), f: typeof fetch = fetch): Promise<boolean> {
  if (!smsConfigured(env)) return false;
  const res = await f(`https://api.twilio.com/2010-04-01/Accounts/${env.sid}/Messages.json`, {
    method: "POST",
    headers: {
      authorization: "Basic " + Buffer.from(`${env.sid}:${env.token}`).toString("base64"),
      "content-type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ To: to, From: env.from!, Body: telegramBody(text) }),
  });
  if (!res.ok) console.error("sms failed", res.status);
  return res.ok;
}
