import { test } from "node:test";
import assert from "node:assert/strict";
import { Store } from "../src/store/store.ts";

test("same phone maps to the same caller and stores no raw number", () => {
  const s = new Store(null);
  const a = s.caller("+15551234567");
  const b = s.caller("+15551234567");
  assert.equal(a, b);
  assert.ok(!JSON.stringify(s.db).includes("5551234567"));
});

test("trust is clamped to 0..1", () => {
  const s = new Store(null);
  const c = s.caller("+1");
  s.adjustTrust(c, 5);
  assert.equal(c.trust, 1);
  s.adjustTrust(c, -5);
  assert.equal(c.trust, 0);
});

test("rumours pass between callers but never back to their source", () => {
  const s = new Store(null);
  const a = s.caller("+1"), b = s.caller("+2");
  const r = s.seedRumour(a, "the lamp burned blue");
  assert.equal(s.rumoursFor(a).length, 0);
  assert.equal(s.rumoursFor(b)[0]?.id, r.id);
  s.markHeard(b, r);
  assert.equal(s.rumoursFor(b).length, 0);
});
