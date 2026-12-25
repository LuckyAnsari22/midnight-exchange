import { test } from "node:test";
import assert from "node:assert/strict";
import { createDirector, type DirectorOptions } from "../src/call/director.ts";
import { LINES, SMALL_THINGS, spoken } from "../src/content.ts";

// Stand-in lines of about four seconds each, so these tests don't change when Lucky's words do.
for (const key of Object.keys(LINES)) LINES[key] = { source: "TODO_LUCKY", text: `Line ${key} `.padEnd(65, "x") };

/** A call on a fake clock. `log` is what the caller hears, in order. */
function call(over: Partial<DirectorOptions> = {}) {
  let t = 0; const log: string[] = []; let text = ""; const screens: string[] = []; let ended = false;
  const d = createDirector({
    code: "abc", lastSmallThing: null, now: () => t, secondsPerChar: 0.06, limitSeconds: 300, write: null,
    clipSeconds: { murmurs: 8, drums: 5, bass: 5, melody: 5, song: 30 },
    out: {
      say: (tok, last) => { text += tok; if (last) { log.push(text); text = ""; } },
      play: (c) => log.push(`[${c}]`), voice: () => {}, screen: (e) => screens.push(e.type), end: () => { ended = true; },
    }, ...over,
  });
  d.start();
  const pass = async (seconds: number) => { for (const end = t + seconds; t < end && !ended; t += 0.2) { d.tick(); await d.idle(); } };
  /** Let her finish talking, then speak. */
  const say = async (words: string) => { await pass(15.5 / 2); d.words(words); await d.idle(); };
  return { d, log, screens, pass, say, time: () => t, ended: () => ended, heard: () => log.join(" | ") };
}
const has = (log: string[], key: string) => log.some((l) => l.includes(spoken(key, SMALL_THINGS[0].id)) || l.includes(spoken(key)));

test("a completely silent caller hears the whole story and the whole song, under four minutes", async () => {
  const c = call();
  await c.pass(400);
  assert.equal(c.ended(), true);
  assert.deepEqual(c.log.filter((l) => /^\[\w+\]$/.test(l)), ["[murmurs]", "[drums]", "[bass]", "[melody]", "[song]"]);
  for (const key of ["reached.still_there", "drift.admit", "song.thats_it", "remember.forgot", "goodbye.farewell"]) assert.ok(has(c.log, key), key);
  assert.ok(!has(c.log, "time_up"));
  assert.ok(c.time() < 240, `${c.time()}s`);
});

test("talking before she has asked does not skip the question", async () => {
  const c = call();
  c.d.words("hello"); await c.pass(4);
  c.d.words("I'm Sam");             // she reacts, then starts asking about the small thing
  c.d.words("mhm");                 // too soon: she hasn't asked yet
  assert.equal(c.d.state.beat, "reached");
  await c.pass(7.5);
  c.d.words("sure");
  assert.equal(c.d.state.beat, "heard");
});

test("a line the caller cut off is said again before the story moves", async () => {
  const c = call();
  c.d.words("hello"); await c.pass(4);
  c.d.words("I'm Sam");
  c.d.interrupted("Okay.");
  c.d.words("wait, what");
  assert.equal(c.d.state.beat, "reached");
  assert.ok(has([c.log.at(-1)!], "reached.small_thing"));
});

test("cutting in just before the song never loses the song", async () => {
  const c = call();
  for (let i = 0; i < 90 && c.d.state.beat !== "song"; i++) { await c.pass(1); if (c.d.state.beat !== "noise" || c.time() > 2) c.d.words("okay then"); }
  assert.equal(c.d.state.beat, "song");
  c.d.interrupted("Okay.");
  const before = c.log.filter((l) => l === "[song]").length;
  await c.pass(5);                  // they say nothing more
  assert.equal(c.log.filter((l) => l === "[song]").length, before + 1);
  await c.pass(60);
  assert.ok(has(c.log, "song.thats_it"));
});

test("distress stops the song at once, and the call outlasts its time limit", async () => {
  const c = call({ limitSeconds: 60 });
  c.d.words("hello"); await c.pass(4);
  c.d.words("I want to die"); await c.pass(200);
  assert.ok(has(c.log, "step_out"));
  assert.equal(c.ended(), false);
  assert.ok(!has(c.log, "time_up"));
  c.d.words("I'm okay now. back to the song please");
  assert.equal(c.d.state.paused, false);
});

test("distress during the goodbye still stops the goodbye", async () => {
  const c = call();
  while (!has(c.log, "goodbye.farewell")) await c.pass(0.2);
  c.d.words("bye"); c.d.words("I want to kill myself");
  await c.pass(30);
  assert.ok(has(c.log, "step_out"));
  assert.equal(c.ended(), false);
});

test("the time limit says goodbye, then ends", async () => {
  const c = call({ limitSeconds: 5 });
  await c.pass(5.4);
  assert.ok(has(c.log, "time_up"));
  assert.equal(c.ended(), false);
  await c.pass(5);
  assert.equal(c.ended(), true);
});

test("Claude hears what was said, and its line comes before the fixed one", async () => {
  const seen: string[] = [];
  const c = call({ write: async ({ history, onText }) => { seen.push(history.map((m) => m.content).join("|")); onText("Sam. "); onText("Good."); } });
  c.d.words("hello"); await c.pass(4);
  c.d.words("I'm Sam"); await c.d.idle();
  assert.match(seen[0], /hello\|.*\|I'm Sam/);
  assert.equal(c.log.at(-1), `Sam. Good. ${spoken("reached.small_thing", SMALL_THINGS[0].id)}`);
});

test("a key press has no words to reply to, so Claude is not asked", async () => {
  let asked = 0;
  const c = call({ write: async () => { asked++; } });
  c.d.words("hello"); await c.pass(4);
  c.d.key(); await c.d.idle(); // nothing said since she spoke
  assert.equal(asked, 0);
  assert.ok(has(c.log, "reached.react"));
});

test("Claude is told the beat it is replying in, and the terminal sees all eight beats", async () => {
  const requests: string[] = [], beats: string[] = []; const log: string[] = [];
  const out = { say: (t: string) => log.push(t), play: () => {}, voice: () => {}, screen: () => {}, end: () => {}, beat: (b: string) => { beats.push(b); } };
  const c = call({ out, write: async ({ request, onText }) => { requests.push(`${request.beat}.${request.line}`); onText("Okay."); } });
  for (let i = 0; i < 60 && c.d.state.beat !== "goodbye"; i++) { await c.pass(8); c.d.words("I think"); await c.d.idle(); }
  assert.deepEqual(requests, ["reached.react", "reached.react", "heard.react", "drift.react", "opinion.react"]);
  assert.deepEqual(beats, ["noise", "reached", "heard", "drift", "opinion", "song", "remember", "goodbye"]);
});
