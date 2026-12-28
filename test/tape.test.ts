import { test } from "node:test";
import assert from "node:assert/strict";
import { arrange, BARS, isTape, mark, story, TOUCHES } from "../src/game/tape.ts";

const every = Array.from({ length: 16 ** 4 }, (_, n) => n.toString(16).padStart(4, "0"));

test("a mark says how a part came back and how long it took, in one character", () => {
  const all = TOUCHES.flatMap((t) => [0, 15, 30, 90].map((s) => mark("drums", t, s)));
  assert.equal(new Set(all).size, 16);
  for (const m of all) assert.match(m, /^[0-9a-f]$/);
});

test("the noise is judged on a quicker clock than the other parts", () => {
  assert.notEqual(mark("opening", "spoke", 1), mark("opening", "spoke", 8));
  assert.equal(mark("drums", "spoke", 1), mark("drums", "spoke", 8));
});

test("odd times never break a mark", () => {
  for (const s of [-1, 0, 1e9, NaN, Infinity]) assert.match(mark("bass", "waited", s), /^[0-9a-f]$/);
});

test("only four marks make a tape", () => {
  for (const ok of ["0000", "3f9a"]) assert.ok(isTape(ok));
  for (const bad of ["", "000", "00000", "00g0", "ABCD", "3f9a\n", "../x", null, 1234]) assert.ok(!isTape(bad), String(bad));
});

test("every tape is a different arrangement", () => {
  assert.equal(new Set(every.map((id) => JSON.stringify(arrange(id)))).size, every.length);
});

test("no tape is worse than another: none has a silent bar or a missing part, and all end whole", () => {
  for (const id of every) {
    const parts = Object.values(arrange(id));
    for (const p of parts) assert.equal(p.length, BARS);
    for (let bar = 0; bar < BARS; bar++) assert.ok(parts.some((p) => p[bar] > 0), `${id} is silent in bar ${bar}`);
    for (const p of parts) assert.deepEqual(p.slice(-4), [2, 2, 2, 2], id);
  }
});

test("a tape can tell how each part came back", () => {
  const id = mark("opening", "waited", 9) + mark("drums", "asked", 5) + mark("bass", "key", 20) + mark("melody", "spoke", 30);
  assert.deepEqual(story(id), [
    { part: "opening", touch: "waited", within: null, over: 7 }, { part: "drums", touch: "asked", within: 12, over: 0 },
    { part: "bass", touch: "key", within: 22, over: 12 }, { part: "melody", touch: "spoke", within: 35, over: 22 },
  ]);
});
