import { test } from "node:test";
import assert from "node:assert/strict";
import { ALL_SMALL_THINGS, examples, fill, LINES, SMALL_THINGS, wordProblems, withoutGaps, type Script } from "../src/content.ts";

const mine = (text: string): Script => ({ text, source: "MY_WORDS" });

test("every line is either Lucky's words or a gap with a question", () => {
  for (const [key, l] of [...Object.entries(LINES), ...ALL_SMALL_THINGS.map((t) => [t.id, t] as const)]) {
    assert.ok(["MY_WORDS", "TODO_LUCKY"].includes(l.source), key);
    assert.ok(l.source === "MY_WORDS" ? l.text : l.question, key);
    assert.doesNotMatch(l.question ?? "", /[\[\]]/, key); // brackets mark a gap
  }
  assert.ok(SMALL_THINGS.length >= 1);
});

test("the lines that keep people safe and honest are never a gap", () => {
  for (const key of ["i_am_ai", "step_out", "support", "support_quiet"]) assert.ok(LINES[key].text, key);
});

test("the word check wants a source, a text, and the exact words", () => {
  const doc = "# My words\n## Confirmed phrases\n- “Me too. That’s why I wrote it down.”\n- made up phrase A\n\n## Did you say these?\n- not yet";
  assert.deepEqual(wordProblems({ a: mine("Me too. That's why I wrote it down. {smallThing}.") }, doc), []);
  for (const bad of [mine("Me too, that is why I wrote it down."), mine("not yet"), mine(""), { text: "a draft", source: "TODO_LUCKY" as const, question: "?" }])
    assert.equal(wordProblems({ a: bad }, doc).length, 1, bad.text);
});

test("only approved lines are examples, with this beat's first", () => {
  const lines = { "heard.question": mine("two"), "drift.admit": mine("one {smallThing}"), nudge: { text: "draft", source: "TODO_LUCKY" as const } };
  assert.deepEqual(examples("drift", lines), ["one that thing", "two"]);
});

test("small things are filled in, and gaps never reach Claude", () => {
  assert.equal(fill("Yes. {smallThing}. You kept it.", "switch off the stove"), "Yes. Switch off the stove. You kept it.");
  assert.equal(withoutGaps("Okay. [TODO_LUCKY: what?] [TODO_LUCKY: cut sho"), "Okay.");
});
