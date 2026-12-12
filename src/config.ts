const num = (v: string | undefined, d: number) => (v && !Number.isNaN(Number(v)) ? Number(v) : d);

export const config = {
  port: num(process.env.PORT, 8080),
  publicHost: process.env.PUBLIC_HOST ?? "localhost:8080",
  model: process.env.MODEL ?? "claude-sonnet-5-5",
  maxCallSeconds: num(process.env.MAX_CALL_SECONDS, 300),
  maxCallsPerCallerPerDay: num(process.env.MAX_CALLS_PER_CALLER_PER_DAY, 6),
  globalDailyMinutes: num(process.env.GLOBAL_DAILY_MINUTES, 120),
  hashSalt: process.env.CALLER_HASH_SALT ?? "dev-salt",
  patchMode: (process.env.PATCH_MODE === "handoff" ? "handoff" : "config") as "config" | "handoff",
  silenceSeconds: num(process.env.SILENCE_SECONDS, 12),
  dataFile: process.env.DATA_FILE ?? "data/state.json",
};
