import { test } from "node:test";
import assert from "node:assert/strict";
import { judgeAccusation, whoIs } from "../src/legacy/game.ts";

test("naming Dot with two clues convicts her", () => {
  const v = judgeAccusation("it was you, Dot", ["cut_inside", "key_time"]);
  assert.deepEqual([v.kind, (v as any).ending], ["ending", "truth"]);
});

test("naming Dot with one clue is unproven and the game continues", () => {
  assert.equal(judgeAccusation("Dot", ["cut_inside"]).kind, "unproven");
});

test("accusing an innocent ends the game badly", () => {
  const v = judgeAccusation("Father Abel", ["cut_inside", "key_time", "torn_log"]);
  assert.equal((v as any).ending, "wrong");
});

test("unknown names are unproven, not an ending", () => {
  assert.equal(whoIs("the mailman"), null);
  assert.equal(judgeAccusation("the mailman", []).kind, "unproven");
});

test("a named resident wins over the word 'you'", () => {
  assert.equal(whoIs("Father Abel, you did it"), "abel");
});
