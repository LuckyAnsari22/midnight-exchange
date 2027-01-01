// Whole calls against the real server, played by the fake Twilio in scripts/sim-call.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CALLERS, check, simServer, simulate, type Caller, type SimOptions } from "../scripts/sim-call.ts";

const play = (name: string, o: SimOptions, callers: readonly Caller[]) => test(name, { concurrency: true }, async (t) => {
  const sim = await simServer(o);
  await Promise.all(callers.map((who) => t.test(who, async () => {
    const r = await simulate(who, sim.port, o);
    assert.deepEqual(check(who, r, o), [], r.transcript.join("\n"));
  })));
  const saved = JSON.stringify(sim.server.state()) + sim.server.output();
  await sim.stop();
  for (const words of ["hoodie", "make a difference", "want to be here", "like the rain"]) assert.ok(!saved.includes(words), "a caller's words were saved or logged");
});

play("every caller gets their song, and distress stops the game", {}, CALLERS);
play("Claude never answers", { claude: "slow" }, ["chatty", "distressed"]);
play("Claude is down", { claude: "down" }, ["interrupting", "distressed"]);
play("no clips, no second voice, and Twilio never says when she speaks", { clips: false, rejectVoice: true, events: false }, ["chatty", "silent"]);

test("noise that waits for the caller to finish talking is still caught", () => {
  const call = { transcript: [], played: ["song"], endedByHer: true, seconds: 200, hushedAfter: 12, problems: [] };
  assert.equal(check("rambling", call).length, 1);              // the rambling caller's first words take 12 seconds
  assert.equal(check("rambling", { ...call, hushedAfter: 2.5 }).length, 0);
  assert.equal(check("rambling", { ...call, hushedAfter: 2.5 }, { speed: 1 }).length, 1, "at real speed, 2.5 seconds is too long");
});
