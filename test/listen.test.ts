import { test } from "node:test";
import assert from "node:assert/strict";
import { listen } from "../src/game/listen.ts";
import { initialState } from "../src/game/beats.ts";
import { LINES, SMALL_THINGS, script } from "../src/content.ts";

const at = (over = {}) => ({ ...initialState(), started: true, beat: "heard" as const, ...over });
const kind = (words: string, over = {}) => { const e = listen(words, at(over), ["stove"]); return "aboutAi" in e ? "ai" : e.type; };

test("distress is heard", () => {
  for (const w of ["I want to die", "I'm going to kill myself", "I don’t want to be here anymore", "I've been feeling suicidal", "I can't go on", "I took too many pills", "he's hurting me", "I think I'm having a panic attack"])
    assert.equal(kind(w), "distress", w);
});

test("ordinary talk and jokes are not distress", () => {
  for (const w of ["this song is killing me", "I'm dying to hear it", "my phone died", "I could murder a coffee", "you cut me off", "I'm not sure"])
    assert.equal(kind(w), "caller_spoke", w);
});

test("questions about being an AI are told apart from other questions", () => {
  for (const w of ["are you an AI?", "Am I talking to a real person", "is this a robot", "you're a recording"]) assert.equal(kind(w), "ai", w);
  for (const w of ["what song is it", "Who made it?"]) assert.equal(kind(w), "caller_asked_question", w);
});

test("the small thing is recognised, even when asked as a question", () => {
  for (const [w, remembered] of [["the stove?", true], ["switch off the stove", true], ["I forgot", false]] as const)
    assert.deepEqual(listen(w, at({ beat: "remember" }), ["stove"]), { type: "caller_spoke", remembered });
});

test("after distress only a clear request restarts the game", () => {
  const wants = (w: string) => { const e = listen(w, at({ paused: true }), []); return e.type === "caller_spoke" && !!e.wantsGame; };
  for (const w of ["back to the song", "okay, let's keep going", "can we finish the song?"]) assert.equal(wants(w), true, w);
  for (const w of ["thank you", "I don't want to play the game", "okay", "stop the song"]) assert.equal(wants(w), false, w);
});

test("every line has text and an honest source", () => {
  const all = [...Object.values(LINES), ...SMALL_THINGS];
  for (const l of all) { assert.ok(l.text); assert.ok(["MY_WORDS", "TODO_LUCKY"].includes(l.source)); }
  assert.ok(SMALL_THINGS.length >= 2, "a returning caller needs a different one");
  assert.equal(script("remember", "remembered", "stove").text, "Yes. Switch off the stove. You kept it for me.");
});
