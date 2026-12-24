import { test } from "node:test";
import assert from "node:assert/strict";
import { Store } from "../src/store/store.ts";
import { admit, recordCall } from "../src/store/limits.ts";

test("per-caller daily limit blocks after the cap", () => {
  const s = new Store(null);
  for (let i = 0; i < 6; i++) recordCall(s, "x", 30);
  assert.deepEqual(admit(s, "x"), { ok: false, reason: "caller_limit" });
  assert.deepEqual(admit(s, "y"), { ok: true });
});

test("global minute budget blocks everyone", () => {
  const s = new Store(null);
  recordCall(s, "x", 121 * 60);
  assert.deepEqual(admit(s, "y"), { ok: false, reason: "global_budget" });
});

test("later segments of one call do not count as extra calls", () => {
  const s = new Store(null);
  for (let i = 0; i < 6; i++) recordCall(s, "x", 30, i === 0);
  assert.deepEqual(admit(s, "x"), { ok: true });
});
