import { test } from "node:test";
import assert from "node:assert/strict";
import { limiter, toMessages } from "../src/character/llm.ts";
import { buildPrompt, GOALS, limitFor } from "../src/character/prompt.ts";

const run = (chunks: string[], words: number, sentences: number) => {
  let said = ""; const pass = limiter({ words, sentences }, (t) => { said += t; });
  const open = chunks.map(pass).at(-1); return { said, open };
};

test("the length limit holds whatever Claude sends", () => {
  assert.deepEqual(run(["One tw", "o three ", "four"], 3, 2), { said: "One two three...", open: false });
  assert.deepEqual(run(["Oh. Hi", " Sam. And", " more"], 20, 2), { said: "Oh. Hi Sam.", open: false });
  assert.deepEqual(run(["Oh... wait. *Okay*"], 20, 2), { said: "Oh... wait. Okay", open: true });
  assert.deepEqual(run(["  Hi Sam. \n"], 20, 1), { said: "Hi Sam.", open: true });
});

test("each request carries the goal, his approved lines and the limit", () => {
  const request = { beat: "drift", line: "react", length: "brief" } as const;
  const p = buildPrompt(request, 1, { "drift.admit": { text: "MINE", source: "MY_WORDS" }, nudge: { text: "DRAFT", source: "TODO_LUCKY" } });
  assert.ok(p.includes(GOALS.drift) && p.includes("- MINE") && p.includes(`${limitFor(request).words} words`));
  assert.ok(!p.includes("DRAFT"));
});

test("in distress there is no goal, no example and no character", () => {
  const p = buildPrompt({ beat: "opinion", line: "support" }, 2, { nudge: { text: "MINE", source: "MY_WORDS" } });
  assert.ok(!p.includes(GOALS.opinion) && !p.includes("MINE") && p.includes("Drop the character"));
});

test("the caller always comes first and last, as Claude's API needs", () => {
  const him = (content: string) => ({ role: "assistant" as const, content }), you = (content: string) => ({ role: "user" as const, content });
  assert.deepEqual(toMessages([him("Okay so"), you("hello"), him("[TODO_LUCKY: x]"), you("Sam"), him("")]), [you("hello"), you("Sam")]);
});
