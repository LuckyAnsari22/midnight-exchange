import { test } from "node:test";
import assert from "node:assert/strict";
import { createDirector, type DirectorOptions } from "../src/call/director.ts";
import { LINES, SMALL_THINGS, spoken } from "../src/content.ts";

// Stand-in lines of about four seconds each, so these tests don't change when Lucky's words do.
for (const key of Object.keys(LINES)) LINES[key] = { source: "TODO_LUCKY", text: `Line ${key} `.padEnd(65, "x") };

/** A call on a fake clock, with a stand-in Twilio that plays speech at 16 characters a second. `log` is what was sent, in order. */
function call({ signals = true, ...over }: Partial<DirectorOptions> & { signals?: boolean } = {}) {
  let t = 0; const log: string[] = []; const screens: string[] = []; let ended = false;
  let text = "", at = 0, closed = false, on = false;
  const d = createDirector({
    code: "abc", lastSmallThing: null, now: () => t, limitSeconds: 300, write: null, judge: null,
    clipSeconds: { murmurs: 8, drums: 5, bass: 5, melody: 5, song: 30 },
    out: {
      say: (tok, last) => { if (closed) { text = ""; at = 0; closed = false; } text += tok; if (last) { log.push(text); closed = true; } },
      play: (c) => { log.push(`[${c}]`); text = ""; at = 0; }, hush: () => { log.push("[hush]"); text = ""; at = 0; on = false; },
      voice: (v) => log.push(`(${v})`), screen: (e) => { screens.push(e.type); log.push(`<${e.type}>`); }, end: () => { ended = true; },
    }, ...over,
  });
  d.start();
  const hear = () => {
    if (!signals || !text) return;
    if (at < text.length) { if (!on) { on = true; d.speaking(true); } at += 3.2; if (at < text.length) d.played(text.slice(0, at)); }
    else if (closed && on) { on = false; d.speaking(false); }
  };
  const pass = async (seconds: number, wait = true) => { for (const end = t + seconds; t < end && !ended; t += 0.2) { hear(); d.tick(); if (wait) await d.idle(); else await new Promise((r) => setImmediate(r)); } };
  /** Twilio stops her when the caller speaks over her. */
  const interrupt = (heard: string) => { text = ""; on = false; d.interrupted(heard); };
  const spoken = () => log.filter((l) => !/^[<(]|hush/.test(l));
  return { d, log, spoken, screens, pass, interrupt, time: () => t, ended: () => ended };
}
const has = (log: string[], key: string) => log.some((l) => l.includes(spoken(key, SMALL_THINGS[0].id)) || l.includes(spoken(key)));

test("a completely silent caller hears the whole story and the whole song, under four minutes", async () => {
  const c = call();
  await c.pass(400);
  assert.equal(c.ended(), true);
  assert.deepEqual(c.spoken().filter((l) => /^\[\w+\]$/.test(l)), ["[murmurs]", "[drums]", "[bass]", "[melody]", "[song]"]);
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
  c.interrupt("Okay.");
  c.d.words("wait, what");
  assert.equal(c.d.state.beat, "reached");
  assert.ok(has([c.spoken().at(-1)!], "reached.small_thing"));
});

test("cutting in just before the song never loses the song", async () => {
  const c = call();
  for (let i = 0; i < 90 && c.d.state.beat !== "song"; i++) { await c.pass(1); if (c.d.state.beat !== "noise" || c.time() > 2) c.d.words("okay then"); }
  assert.equal(c.d.state.beat, "song");
  c.interrupt("Okay.");
  const before = c.log.filter((l) => l === "[song]").length;
  await c.pass(12);                 // they say nothing more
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
  assert.equal(c.spoken().at(-1), `Sam. Good. ${spoken("reached.small_thing", SMALL_THINGS[0].id)}`);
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
  const out = { say: (t: string) => log.push(t), play: () => {}, hush: () => {}, voice: () => {}, screen: () => {}, end: () => {}, beat: (b: string) => { beats.push(b); } };
  const c = call({ out, write: async ({ request, onText }) => { requests.push(`${request.beat}.${request.line}`); onText("Okay."); } });
  for (let i = 0; i < 60 && c.d.state.beat !== "goodbye"; i++) { await c.pass(8); c.d.words("I think"); await c.d.idle(); }
  assert.deepEqual(requests, ["reached.react", "reached.react", "heard.react", "drift.react", "opinion.react"]);
  assert.deepEqual(beats, ["noise", "reached", "heard", "drift", "opinion", "song", "remember", "goodbye"]);
});

// ---- interruptions, failures and distress ----

const PLAIN = { murmurs: 8, drums: 5, bass: 5, melody: 5, song: 30 };
/** Speak whenever she has finished, until the given beat. */
const until = async (c: ReturnType<typeof call>, beat: string) => {
  c.d.words("hello");
  for (let i = 0; i < 120 && c.d.state.beat !== beat; i++) { await c.pass(3); c.d.words("I think so"); }
  assert.equal(c.d.state.beat, beat);
};

test("in the noise, a sound or a key stops it and tells the screen before Claude is asked", async () => {
  for (const start of ["talking", "words", "key", "interrupt"] as const) {
    const order: string[] = [];
    const c = call({ clipSeconds: { ...PLAIN, murmurs: 3 }, write: async ({ onText }) => { order.push("claude"); onText("Hi."); } });
    await c.pass(start === "interrupt" ? 6 : 3);
    const before = c.log.length;
    if (start === "talking") c.d.talking(true);
    if (start === "words") c.d.words("hello");
    if (start === "key") c.d.key();
    if (start === "interrupt") c.interrupt("Line");
    assert.deepEqual(c.log.slice(before, before + 3), ["[hush]", "<reached>", "<lamps>"], start);
    assert.deepEqual(order, [], start);
    assert.equal(c.d.state.beat, "reached");
  }
});

test("after an interruption only what was heard is kept", async () => {
  const c = call({ write: async ({ onText }) => { onText("One two three."); } });
  c.d.words("hello"); await c.pass(6);
  c.d.words("I'm Sam"); await c.pass(0.4);
  c.interrupt("One two");
  assert.equal(c.d.history.at(-1)!.content, "One two");
  // Without Twilio's own account, we keep what it said it had played.
  const k = call();
  k.d.words("hello"); await k.pass(2);
  k.d.key();
  const kept = k.d.history.filter((m) => m.role === "assistant").map((m) => m.content)[0];
  assert.ok(kept.length > 5 && kept.length < 60, kept);
});

test("a late interrupt about her last line doesn't stop the new one", async () => {
  const c = call({ clipSeconds: { ...PLAIN, murmurs: 3 } });
  await c.pass(6);                   // her racing thoughts
  c.d.talking(true); c.d.words("hello");
  const said = c.spoken().length;
  c.d.interrupted("Line noise.racing");
  await c.pass(1);
  assert.equal(c.spoken().length, said);
  assert.equal(c.d.history[0].content, "Line noise.racing");
});

test("a reply still being written is dropped when the caller says more", async () => {
  const late: ((t: string) => void)[] = [];
  const c = call({ write: ({ onText }) => new Promise(() => { late.push(onText); }) });
  c.d.words("hello"); await c.pass(6);
  c.d.words("I'm Sam"); await c.pass(0.4, false);
  c.d.talking(true); await c.pass(0.4, false);
  c.d.words("and I like the rain"); await c.pass(0.4, false);
  assert.equal(late.length, 2);
  const before = c.log.length;
  late[0]("OLD"); late[1]("New.");
  assert.ok(!c.d.history.some((m) => m.content.includes("OLD")));
  assert.ok(c.d.history.at(-1)!.content.includes("New."));
  assert.equal(c.log.length, before);
});

test("she sends one thing at a time, so nothing old waits its turn", async () => {
  const c = call();
  await until(c, "drift");
  assert.ok(!c.log.includes("[drums]"));
  await c.pass(5);
  assert.ok(c.log.includes("[drums]") && !has(c.log, "drift.drift"));
  await c.pass(6);
  assert.ok(has(c.log, "drift.drift"));
  // Her voice changes between replies, and before the thought.
  assert.ok(c.log.lastIndexOf("(racing)") > c.log.indexOf("[drums]") && c.log.lastIndexOf("(racing)") < c.log.findIndex((l) => l.includes("drift.drift")));
});

test("when Claude is slow she thinks aloud, and when it never answers she says the fixed line", async () => {
  const c = call({ write: () => new Promise(() => {}) });
  c.d.words("hello"); await c.pass(6);
  c.d.words("I'm Sam"); await c.pass(3, false);
  assert.ok(c.d.history.at(-1)!.content.includes("Line thinking"));
  await c.pass(5, false);
  assert.ok(has(c.log, "reached.react") && has(c.log, "reached.small_thing"));
});

test("every failure still leads to the song", async () => {
  const none = { murmurs: null, drums: null, bass: null, melody: null, song: null };
  const failures: Record<string, Parameters<typeof call>[0]> = {
    "Claude never answers": { write: () => new Promise(() => {}) },
    "Claude is down": { write: async () => { throw new Error("down"); } },
    "no clips": { clipSeconds: none },
    "Twilio never tells us about her voice": { signals: false },
    "everything at once": { clipSeconds: none, signals: false, write: () => new Promise(() => {}) },
  };
  const log = console.error; console.error = () => {};
  try {
    for (const [name, over] of Object.entries(failures)) for (const chatty of [true, false]) {
      const c = call(over);
      let last = 0;
      while (!c.ended() && c.time() < 400) {
        await c.pass(1, false);
        if (chatty && c.time() - last > 11) { last = c.time(); c.d.words("I think so"); }
      }
      const about = `${name}, ${chatty ? "talking" : "silent"}`;
      assert.ok(c.screens.includes("song"), about);
      assert.ok(over!.clipSeconds ? has(c.log, "missing_song") : c.log.includes("[song]"), about);
      assert.ok(has(c.log, "song.thats_it"), about);
      assert.ok(c.ended() && !has(c.log, "time_up"), `${about}: ${c.time()}s`);
    }
  } finally { console.error = log; }
});

test("a clip Twilio can't play becomes a line, and the story goes on", async () => {
  const c = call({ clipSeconds: PLAIN });
  await until(c, "song");
  while (!c.log.includes("[song]")) await c.pass(0.2);
  c.d.clipFailed(); await c.pass(8);
  assert.ok(has(c.log, "missing_song") && has(c.log, "song.thats_it"));
});

test("Claude's judgement stops the game mid-sentence, and only once", async () => {
  let answer = (_: boolean) => {};
  const c = call({ judge: () => new Promise((r) => { answer = r; }), write: async ({ onText }) => onText("Okay.") });
  c.d.words("hello"); await c.pass(6);
  c.d.words("nobody would miss me"); await c.pass(1);
  const yes = answer;
  assert.equal(c.d.state.paused, false); // she doesn't wait for it
  yes(true); await new Promise((r) => setImmediate(r));
  assert.equal(c.d.state.paused, true);
  await c.pass(30);
  assert.ok(has(c.spoken().slice(-2), "step_out") || has(c.spoken().slice(-2), "support_quiet"));
  assert.ok(!has(c.log, "heard.question"));
  c.d.words("back to the song please");
  yes(true); await new Promise((r) => setImmediate(r));
  assert.equal(c.d.state.paused, false);
});

test("a line cut off at its first word is said again, but only once", async () => {
  const c = call();
  await until(c, "song");
  while (!has(c.log, "song.thats_it")) { await c.pass(0.2); }
  await c.pass(0.6);
  for (const again of [true, false]) {
    const from = c.log.length;
    c.interrupt("Line"); c.d.words("wow");
    await c.pass(0.6);
    assert.equal(has(c.log.slice(from), "song.thats_it"), again);
  }
});
