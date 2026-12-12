import { test } from "node:test";
import assert from "node:assert/strict";
import { recordTtft, ttftSummary, resetMetrics } from "../src/metrics.ts";

test("p50 and p95 over recorded samples", () => {
  resetMetrics();
  assert.equal(ttftSummary().n, 0);
  for (let i = 1; i <= 100; i++) recordTtft(i * 10);
  const s = ttftSummary();
  assert.equal(s.n, 100);
  assert.equal(s.p50, 510);
  assert.equal(s.p95, 960);
});
