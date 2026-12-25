import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ALL_SMALL_THINGS, examples, fill, LINES, SAFETY_LINES, safetyText, SMALL_THINGS, wordProblems, withoutGaps, type Script } from "../src/content.ts";

const mine = (text: string): Script => ({ text, source: "MY_WORDS" });

test("every line is either Lucky's words or a gap with a question", () => {
  for (const [key, l] of [...Object.entries(LINES), ...ALL_SMALL_THINGS.map((t) => [t.id, t] as const)]) {
    assert.ok(["MY_WORDS", "TODO_LUCKY", "VERIFIED"].includes(l.source), key);
    assert.ok(l.source === "TODO_LUCKY" ? l.question : l.text, key);
    assert.doesNotMatch(l.question ?? "", /[\[\]]/, key); // brackets mark a gap
  }
  assert.ok(SMALL_THINGS.length >= 2, "a returning caller needs a different one");
});

test("she can always say she is an AI", () => assert.ok(LINES.i_am_ai.text));

test("the words for a caller in distress come only from docs/SAFETY.md", () => {
  const kept = safetyText("- `step_out`: “One. It’s real.”\n- `support`: TODO_LUCKY\n");
  assert.deepEqual(kept.step_out, { source: "VERIFIED", text: "One. It’s real." });
  assert.equal(kept.support.text + kept.support_quiet.text, "");
  const lines = JSON.parse(readFileSync(new URL("../content/lines.json", import.meta.url), "utf8"));
  for (const key of SAFETY_LINES) assert.ok(!(key in lines) && key in LINES, key);
});

test("the word check allows joined phrases but no changed words", () => {
  const doc = "# My words\n## Confirmed phrases\n- “Me too. That’s why I wrote it down.”\n- “there's no green” (a note)\n- “मैं भूल जाऊंगी but okay”\n\n## Did you say these?\n- “not yet”";
  for (const good of ["Me too. That's why I wrote it down. {smallThing}.", "There's no green. Me too.", "{smallThing}. मैं भूल जाऊंगी but okay"])
    assert.deepEqual(wordProblems({ a: mine(good) }, doc), [], good);
  for (const bad of ["Me too. That is why I wrote it down.", "There's no greenery.", "a note", "मैं भूल जाऊंगा but okay", "not yet", ""])
    assert.equal(wordProblems({ a: mine(bad) }, doc).length, 1, bad);
  assert.equal(wordProblems({ a: { text: "a draft", source: "TODO_LUCKY", question: "?" } }, doc).length, 1);
});

test("every line marked as Lucky's really is", () => {
  const all = { ...LINES, ...Object.fromEntries(ALL_SMALL_THINGS.map((t) => [t.id, t])) };
  const marked = Object.fromEntries(Object.entries(all).filter(([, l]) => l.source === "MY_WORDS"));
  assert.deepEqual(wordProblems(marked, readFileSync(new URL("../docs/MY_WORDS.md", import.meta.url), "utf8")), []);
});

test("only approved lines are examples, with this beat's first", () => {
  const lines = { "heard.question": mine("two"), "drift.admit": mine("one {smallThing}"), nudge: { text: "draft", source: "TODO_LUCKY" as const } };
  assert.deepEqual(examples("drift", lines), ["one that thing", "two"]);
});

test("small things are filled in, and gaps never reach Claude", () => {
  assert.equal(fill("Yes. {smallThing}. You kept it.", "switch off the stove"), "Yes. Switch off the stove. You kept it.");
  assert.equal(withoutGaps("Okay. [TODO_LUCKY: what?] [TODO_LUCKY: cut sho"), "Okay.");
});
