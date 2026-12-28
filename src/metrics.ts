/** Honest numbers from real calls, in memory only. Nothing here says who called or what was said. */
const KEEP = 500;
/** Twilio flags a call when the agent takes longer than this to start answering. */
export const TARGET_MS = 1200;

const firstWords: number[] = [], replies: number[] = [];
const endings = { ended: 0, completed: 0, failed: 0 };
let errors: Record<string, number> = {};

const keep = (list: number[], ms: number) => { list.push(ms); if (list.length > KEEP) list.shift(); };
function summary(list: number[]) {
  if (!list.length) return { n: 0, p50: null, p95: null };
  const s = [...list].sort((a, b) => a - b);
  const q = (p: number) => Math.round(s[Math.min(s.length - 1, Math.floor(p * s.length))]);
  return { n: s.length, p50: q(0.5), p95: q(0.95) };
}

/** From asking Claude to its first word. */
export const recordTtft = (ms: number) => keep(firstWords, ms);
export const ttftSummary = () => summary(firstWords);

/** From the caller's finished words reaching us to our first line or clip leaving. Twilio's own speech steps come on top. */
export const recordReply = (ms: number) => keep(replies, ms);
export const replySummary = () => ({ ...summary(replies), over_target: replies.filter((ms) => ms > TARGET_MS).length });

/** How calls ended, as Twilio reports it. */
export function recordEnding(status: string, code = "") {
  if (!Object.hasOwn(endings, status)) return;
  endings[status as keyof typeof endings]++;
  if (status !== "failed") return;
  const key = /^\d{5}$/.test(code) ? code : "no code";
  errors[key] = (errors[key] ?? 0) + 1;
}
export const endingSummary = () => ({ ...endings, errors: { ...errors } });

export const resetMetrics = () => { firstWords.length = replies.length = 0; endings.ended = endings.completed = endings.failed = 0; errors = {}; };
