const num = (v: string | undefined, d: number) => (v && !Number.isNaN(Number(v)) ? Number(v) : d);

const DEV_SALT = "dev-salt";

export const config = {
  port: num(process.env.PORT, 8080),
  publicHost: process.env.PUBLIC_HOST ?? "localhost:8080",
  model: process.env.MODEL ?? "claude-sonnet-5-5",
  maxCallSeconds: num(process.env.MAX_CALL_SECONDS, 300),
  maxCallsPerCallerPerDay: num(process.env.MAX_CALLS_PER_CALLER_PER_DAY, 6),
  globalDailyMinutes: num(process.env.GLOBAL_DAILY_MINUTES, 120),
  hashSalt: process.env.CALLER_HASH_SALT || DEV_SALT,
  // ElevenLabs' default ConversationRelay voice, until Lucky picks one
  ttsProvider: process.env.TTS_PROVIDER || "ElevenLabs",
  voice: process.env.VOICE || "UgBBYS2sOqTuMpoF3BR0",
  racingVoice: process.env.RACING_VOICE || "", // her voice while her mind races; blank keeps one voice
  dataFile: process.env.DATA_FILE ?? "data/state.json",
};

/** Reasons this server must not take real calls. Empty when it is safe to start. */
export function productionProblems(env: NodeJS.ProcessEnv = process.env): string[] {
  if (env.NODE_ENV !== "production") return [];
  const problems: string[] = [];
  if (!env.TWILIO_AUTH_TOKEN) problems.push("TWILIO_AUTH_TOKEN is missing, so anyone could place calls on your account.");
  if (!env.CALLER_HASH_SALT || ["change-me", DEV_SALT].includes(env.CALLER_HASH_SALT))
    problems.push("CALLER_HASH_SALT is missing or still the example, so caller numbers could be worked out from their hashes.");
  return problems;
}
