import { test } from "node:test";
import assert from "node:assert/strict";
import { transcriptOf, fallbackSummary } from "../src/legacy/summary.ts";

test("transcript drops the stage cue and tool traffic", () => {
  const t = transcriptOf([
    { role: "user", content: "*the line clicks open*" },
    { role: "assistant", content: [{ type: "text", text: "Hollow Reach." }, { type: "tool_use", id: "1", name: "note_name", input: {} }] },
    { role: "user", content: [{ type: "tool_result", tool_use_id: "1", content: "noted" }] },
    { role: "user", content: "It's Sam." },
  ]);
  assert.equal(t, "Dot: Hollow Reach.\nCaller: It's Sam.");
});

test("fallback summary mentions the call number", () => {
  assert.match(fallbackSummary(2, 8), /call 2/);
});
