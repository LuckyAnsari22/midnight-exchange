import { test } from "node:test";
import assert from "node:assert/strict";
import { Store, cleanDb, SHELF } from "../src/store/store.ts";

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
  assert.deepEqual(db, { callers: { abc: { id: "abc", callCount: 3, lastCallDate: "2026-12-24", smallThing: null, tapes: [], songProgress: [] } }, usage });
});

test("each whole song puts a tape on the caller's shelf, and an unfinished one doesn't", () => {
  const s = new Store(null), c = s.caller("+15550001");
  const end = (tape: string) => s.saveProgress(c, { beat: "goodbye", stage: "", smallThing: "ramen", pieces: ["drums", "bass", "melody"], tape });
  s.saveProgress(c, { beat: "drift", stage: "", smallThing: "ramen", pieces: ["drums"], tape: "3f" });
  assert.deepEqual([c.tapes, c.songProgress], [[], ["drums"]]);
  end("3f9a"); end("0000"); assert.deepEqual(c.tapes, ["3f9a", "0000"]);
  for (let n = 0; n < SHELF; n++) end("1111");
  assert.deepEqual(c.tapes, Array(SHELF).fill("1111"));
});

test("a saved file can only bring back real tapes", () => {
  const db = cleanDb({ callers: { abc: { tapes: ["3f9a", "what they said", 7, null] }, old: { tapeId: "5b1c-old" } } });
  assert.deepEqual([db.callers.abc.tapes, db.callers.old.tapes], [["3f9a"], []]);
});
