/** Rolling latency stats so we can publish honest numbers (time to first spoken token). */
const samples: number[] = [];
export const recordTtft = (ms: number) => { samples.push(ms); if (samples.length > 500) samples.shift(); };
export function ttftSummary() {
  if (!samples.length) return { n: 0, p50: null, p95: null };
  const s = [...samples].sort((a, b) => a - b);
  const q = (p: number) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  return { n: s.length, p50: Math.round(q(0.5)), p95: Math.round(q(0.95)) };
}
export const resetMetrics = () => { samples.length = 0; };
