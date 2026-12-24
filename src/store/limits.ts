import { config } from "../config.ts";
import type { Store } from "./store.ts";

const day = (d = new Date()) => d.toISOString().slice(0, 10);

export type Verdict = { ok: true } | { ok: false; reason: "caller_limit" | "global_budget" };

/** Decide whether a new call may start. Call before answering with ConversationRelay. */
export function admit(store: Store, callerId: string, now = new Date()): Verdict {
  const u = (store.db.world.usage[day(now)] ??= { minutes: 0, perCaller: {} });
  if (u.minutes >= config.globalDailyMinutes) return { ok: false, reason: "global_budget" };
  if ((u.perCaller[callerId] ?? 0) >= config.maxCallsPerCallerPerDay) return { ok: false, reason: "caller_limit" };
  return { ok: true };
}

/** `newCall` is false for later segments of a patched-through call, so one call counts once per caller. */
export function recordCall(store: Store, callerId: string, seconds: number, newCall = true, now = new Date()) {
  const u = (store.db.world.usage[day(now)] ??= { minutes: 0, perCaller: {} });
  u.minutes += seconds / 60;
  if (newCall) u.perCaller[callerId] = (u.perCaller[callerId] ?? 0) + 1;
  store.save();
}

export const CLOSED_LINE =
  "The exchange is shut for the night, caller. The lines are down. Ring me tomorrow.";
