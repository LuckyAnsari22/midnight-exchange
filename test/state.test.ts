import { test } from "node:test";
import assert from "node:assert/strict";
import { Store, cleanDb } from "../src/store/store.ts";

test("same phone maps to the same caller and stores no raw number", () => {
  const s = new Store(null);
  const a = s.caller("+15551234567");
  const b = s.caller("+15551234567");
  assert.equal(a, b);
  assert.ok(!JSON.stringify(s.db).includes("5551234567"));
});

test("loading an old Midnight Exchange file drops everything callers said", () => {
  const usage = { "2026-12-24": { minutes: 2, perCaller: { abc: 1 } } };
  const db = cleanDb({
    callers: { abc: { id: "abc", callCount: 3, nameGiven: "Sam", trust: 0.5, claims: [{ text: "private" }], summary: "private", lastCallAt: "2026-12-24T10:00:00.000Z" } },
    world: { rumours: [{ text: "private" }], endings: {}, usage },
  });
  assert.deepEqual(db, { callers: { abc: { id: "abc", callCount: 3, lastCallDate: "2026-12-24", smallThing: null, tapeId: null, songProgress: [] } }, usage });
});
