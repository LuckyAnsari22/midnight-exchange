import { missingBrowserKeys } from "./call/browser.ts";

/** A setting that isn't a finite number of at least `min` is ignored, so a typo can't close the line or remove a limit. */
export const num = (v: string | undefined, d: number, min = 0) => (v?.trim() && Number.isFinite(Number(v)) && Number(v) >= min ? Number(v) : d);
/** A public name such as calls.example.com. Twilio can't reach localhost, and we add the scheme and path ourselves. */
const isPublicHost = (host: string) => /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*(:\d+)?$/i.test(host);

const DEV_SALT = "dev-salt";

export const config = {
  port: num(process.env.PORT, 8080),
  publicHost: process.env.PUBLIC_HOST ?? "localhost:8080",
  phone: /^\+\d{8,15}$/.test(process.env.PHONE_NUMBER ?? "") ? process.env.PHONE_NUMBER! : null, // shown on the front page
  model: process.env.MODEL ?? "claude-sonnet-5-5",
  maxCallSeconds: num(process.env.MAX_CALL_SECONDS, 300),
  maxCallsPerCallerPerDay: num(process.env.MAX_CALLS_PER_CALLER_PER_DAY, 6),
  drainSeconds: num(process.env.DRAIN_SECONDS, 8), // how long calls may finish when the host stops us. Docker allows 10 in all
  maxCallsAtOnce: num(process.env.MAX_CALLS_AT_ONCE, 5, 1),
  globalDailyMinutes: num(process.env.GLOBAL_DAILY_MINUTES, 120),
  hashSalt: process.env.CALLER_HASH_SALT || DEV_SALT,
  // ElevenLabs' default ConversationRelay voice, until Lucky picks one
  ttsProvider: process.env.TTS_PROVIDER || "ElevenLabs",
  voice: process.env.VOICE || "UgBBYS2sOqTuMpoF3BR0",
  racingVoice: process.env.RACING_VOICE || "", // her voice while her mind races; blank keeps one voice
  audioDir: process.env.AUDIO_DIR || "assets/audio/built",
  simSpeed: num(process.env.SIM_SPEED, 1), // scripts/sim-call.ts runs the clock faster than real life
  dataFile: process.env.DATA_FILE ?? "data/state.json",
};

/** Reasons this server must not take real calls. Empty when it is safe to start. */
export function productionProblems(env: NodeJS.ProcessEnv, safetyGaps: string[], audio: string[]): string[] {
  if (env.NODE_ENV !== "production") return [];
  const problems: string[] = [];
  if (!env.TWILIO_AUTH_TOKEN) problems.push("TWILIO_AUTH_TOKEN is missing, so anyone could place calls on your account.");
  if (!env.CALLER_HASH_SALT || ["change-me", DEV_SALT].includes(env.CALLER_HASH_SALT))
    problems.push("CALLER_HASH_SALT is missing or still the example, so caller numbers could be worked out from their hashes.");
  if (!env.ANTHROPIC_API_KEY) problems.push("ANTHROPIC_API_KEY is missing, so she could only say her fixed lines.");
  if (!isPublicHost(env.PUBLIC_HOST ?? "")) problems.push("PUBLIC_HOST must be a public name such as calls.example.com, with no https:// and no path, or Twilio can't reach us.");
  if (env.SIM_SPEED) problems.push("SIM_SPEED is set. It is only for simulated calls.");
  if (safetyGaps.length) problems.push(`docs/SAFETY.md has no verified text for ${safetyGaps.join(", ")}, so a caller in distress would hear a placeholder.`);
  const half = missingBrowserKeys(env);
  if (half.length) problems.push(`Browser calls are half set up. Missing: ${half.join(", ")}.`);
  problems.push(...audio.map((a) => `Audio: ${a}`));
  return problems;
}
