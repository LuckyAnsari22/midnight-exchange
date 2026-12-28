import { test } from "node:test";
import assert from "node:assert/strict";
import { endingSummary, recordEnding, recordReply, recordTtft, replySummary, ttftSummary, resetMetrics } from "../src/metrics.ts";

test("p50 and p95 over recorded samples", () => {
  resetMetrics();
  assert.equal(ttftSummary().n, 0);
  for (let i = 1; i <= 100; i++) recordTtft(i * 10);
  const s = ttftSummary();
  assert.equal(s.n, 100);
  assert.equal(s.p50, 510);
  assert.equal(s.p95, 960);
});

test("reply times are counted against Twilio's 1.2 second target", () => {
  resetMetrics();
  assert.deepEqual(replySummary(), { n: 0, p50: null, p95: null, over_target: 0 });
  for (const ms of [300, 900, 1200, 1201, 4000]) recordReply(ms);
  assert.deepEqual(replySummary(), { n: 5, p50: 1200, p95: 4000, over_target: 2 });
});

test("endings are counted by status and error code, and odd values can't fill the page", () => {
  resetMetrics();
  recordEnding("ended"); recordEnding("completed"); recordEnding("failed", "64101"); recordEnding("failed", "64101"); recordEnding("failed", "their words"); recordEnding("<script>");
  assert.deepEqual(endingSummary(), { ended: 1, completed: 1, failed: 3, errors: { 64101: 2, "no code": 1 } });
});
