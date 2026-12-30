import { config } from "../config.ts";
import { day, type Caller, type Store } from "./store.ts";

export type Verdict = { ok: true } | { ok: false; reason: "caller_limit" | "global_budget" | "busy" };

/** Decide whether a new call may start. Call before answering with ConversationRelay.
 * `inProgress`: calls happening now. The minute budget can't see them until they end. */
export function admit(store: Store, callerId: string, inProgress = 0, now = new Date()): Verdict {
  const u = store.usage(now);
  if (u.minutes >= config.globalDailyMinutes) return { ok: false, reason: "global_budget" };
  if ((u.perCaller[callerId] ?? 0) >= config.maxCallsPerCallerPerDay) return { ok: false, reason: "caller_limit" };
  if (inProgress >= config.maxCallsAtOnce) return { ok: false, reason: "busy" };
  return { ok: true };
}

/** Count a new call, once, when it starts. A reconnect is not a new call. */
export function countCall(store: Store, caller: Caller, now = new Date()) {
  const u = store.usage(now);
  u.perCaller[caller.id] = (u.perCaller[caller.id] ?? 0) + 1;
  caller.callCount += 1;
  caller.lastCallDate = day(now);
  store.save();
}

/** Add a call's length to the daily budget when it ends. */
export function addMinutes(store: Store, seconds: number, now = new Date()) {
  store.usage(now).minutes += seconds / 60;
  store.save();
}

export const BUSY_LINE = "The line is busy. Please call again in a few minutes.";
export const CLOSED_LINE = "The line is resting for today. Please call again tomorrow.";
/** Said by Twilio, not by her, when a call breaks. */
export const FAILED_LINE = "Something went wrong on our side, not yours. Please call again.";
