import { test } from "node:test";
import assert from "node:assert/strict";
import { Store } from "../src/store/store.ts";
import { admit, addMinutes, countCall } from "../src/store/limits.ts";

test("per-caller daily limit blocks after the cap", () => {
  const s = new Store(null);
  const caller = s.caller("+1");
  for (let i = 0; i < 6; i++) countCall(s, caller);
  assert.deepEqual(admit(s, caller.id), { ok: false, reason: "caller_limit" });
  assert.deepEqual(admit(s, "someone-else"), { ok: true });
});

test("global minute budget blocks everyone", () => {
  const s = new Store(null);
  addMinutes(s, 121 * 60);
  assert.deepEqual(admit(s, "anyone"), { ok: false, reason: "global_budget" });
});

test("calls in progress are capped, because the minute budget only counts finished ones", () => {
  const s = new Store(null);
  assert.deepEqual(admit(s, "anyone", 4), { ok: true });
  assert.deepEqual(admit(s, "anyone", 5), { ok: false, reason: "busy" });
});
