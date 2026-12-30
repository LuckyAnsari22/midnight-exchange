import { test } from "node:test";
import assert from "node:assert/strict";
import { initialState, step, QUIET, SKIP_TO_SONG, type State } from "../src/game/beats.ts";
import type { Beat, Effect, GameEvent } from "../src/game/events.ts";
import { isTape, mark } from "../src/game/tape.ts";

type NoTime<T> = T extends unknown ? Omit<T, "at"> : never;
type Ev = NoTime<GameEvent> & { at?: number };
const THINGS = ["stove", "window", "keys"];
const START = { type: "call_started", code: "k3f9", smallThings: THINGS } as const;
const SPOKE = { type: "caller_spoke" } as const, ASKED = { type: "caller_asked_question" } as const;
const quiet = (quietFor = QUIET) => ({ type: "silence", quietFor }) as const;
const SONG_DONE = { type: "clip_finished", clip: "song" } as const;

const freeze = <T extends object>(o: T): T => { Object.values(o).forEach((v) => v && typeof v === "object" && freeze(v)); return Object.freeze(o); };
/** Run events in order. State is frozen, so any mutation throws. */
function play(events: Ev[], from: State = initialState()) {
  let state = freeze(from); let effects: Effect[] = [];
  const all: Effect[] = [];
  for (const e of events) { ({ state, effects } = step(state, { at: 0, ...e } as GameEvent)); freeze(state); all.push(...effects); }
  return { state, effects, all };
}
const lines = (fx: Effect[]) => fx.flatMap((e) => (e.type === "say" ? [e.line] : []));
const clips = (fx: Effect[]) => fx.flatMap((e) => (e.type === "play" ? [e.clip] : []));
const screens = (fx: Effect[]) => fx.flatMap((e) => (e.type === "screen" ? [e.event] : []));

/** Events that bring a call to the start of each beat. */
const TO: Record<Beat, Ev[]> = { noise: [START] } as any;
TO.reached = [...TO.noise, SPOKE]; TO.heard = [...TO.reached, SPOKE, SPOKE]; TO.drift = [...TO.heard, SPOKE];
TO.opinion = [...TO.drift, SPOKE, SPOKE]; TO.song = [...TO.opinion, SPOKE]; TO.remember = [...TO.song, SONG_DONE]; TO.goodbye = [...TO.remember, SPOKE];
const BEATS = Object.keys(TO) as Beat[];

test("a talkative caller goes through every beat in order and hears the whole song", () => {
  for (const beat of BEATS) assert.equal(play(TO[beat]).state.beat, beat);
  const { state, all } = play([...TO.goodbye, SPOKE]);
  assert.deepEqual(clips(all), ["murmurs", "drums", "bass", "song"]);
  assert.deepEqual(state.pieces, ["drums", "bass", "melody"]);
  assert.equal(all.at(-1)!.type, "end_call");
});

test("the noise ends on speech, an interruption, any key or 9 seconds of silence", () => {
  for (const e of [SPOKE, ASKED, { type: "caller_interrupted" }, { type: "key_pressed" }, quiet(9)] as Ev[])
    assert.equal(play([START, e]).state.beat, "reached", e.type);
  assert.equal(play([START, quiet(8.9)]).state.beat, "noise");
  assert.deepEqual(lines(play([START, quiet(9)]).effects), ["still_there", "small_thing"]);
});

test("one utterance that interrupts the noise is not counted twice", () => {
  const cut = play([START, { type: "caller_interrupted" }]);
  assert.deepEqual(lines(cut.effects), []);
  const spoke = play([SPOKE], cut.state);
  assert.deepEqual([lines(spoke.effects), spoke.state.stage], [["opening"], "opening"]);
  assert.deepEqual(lines(play([quiet(2)], cut.state).effects), ["opening"]); // a cough, with no words after it
});

test("a question gets one detour per beat, then the next one moves the story on", () => {
  for (const beat of ["reached", "heard", "opinion", "remember"] as Beat[]) {
    const first = play([...TO[beat], ASKED]);
    assert.deepEqual([lines(first.effects), first.state.beat], [["answer"], beat]);
    const second = play([ASKED], first.state);
    assert.ok(!lines(second.effects).includes("answer"), beat);
    assert.ok(second.state.beat !== beat || second.state.stage !== first.state.stage, beat);
  }
});

test("asking if she is an AI is always answered and never uses up the detour", () => {
  for (const beat of BEATS.filter((b) => b !== "song")) {
    const r = play([...TO[beat], { ...ASKED, aboutAi: true }, { ...ASKED, aboutAi: true, at: 230 }]);
    assert.equal(lines(r.all).filter((l) => l === "i_am_ai").length, 2, beat);
    assert.equal(r.state.detoured, false);
  }
  const during = play([...TO.song, { ...ASKED, aboutAi: true }]);
  assert.deepEqual(during.effects, []);
  assert.deepEqual(lines(play([SONG_DONE], during.state).effects), ["thats_it", "i_am_ai", "question"]);
});

test("she admits the drift in her very next line, whatever the caller does", () => {
  for (const e of [SPOKE, ASKED, { ...ASKED, aboutAi: true }, { type: "key_pressed" }, quiet(), { ...SPOKE, at: 200 }] as Ev[])
    assert.equal(lines(play([...TO.drift, e]).effects)[0], "admit", JSON.stringify(e));
});

test("silence waits, says one gentle line, then she carries on herself", () => {
  for (const beat of ["reached", "heard", "opinion"] as Beat[]) {
    const wait = play([...TO[beat], quiet(3)]);
    assert.deepEqual(wait.effects, []);
    const gentle = play([quiet()], wait.state);
    assert.deepEqual(lines(gentle.effects), ["nudge"]);
    assert.equal(lines(play([quiet()], gentle.state).effects)[0], "carry");
  }
});

test("remember has two warm outcomes, and silence counts as forgetting", () => {
  const end = (...e: Ev[]) => lines(play([...TO.remember, ...e]).effects);
  assert.deepEqual(end({ ...SPOKE, remembered: true }), ["remembered", "farewell"]);
  assert.deepEqual(end(SPOKE), ["forgot", "farewell"]);
  assert.deepEqual(end(quiet(), quiet()), ["forgot", "farewell"]);
});

test("nothing interrupts the song", () => {
  const { effects, state } = play([...TO.song, SPOKE, ASKED, { type: "key_pressed" }, { type: "caller_interrupted" }, { ...quiet(20), at: 239 }]);
  assert.deepEqual([effects, state.beat], [[], "song"]);
  const song = play(TO.song).effects.find((e) => e.type === "play" && e.clip === "song");
  assert.deepEqual(song, { type: "play", clip: "song", interruptible: false, preemptible: true });
});

test("distress stops the game from any beat, and only the caller can restart it", () => {
  for (const beat of BEATS) {
    const hit = play([...TO[beat], { type: "distress", at: 20 }]);
    assert.deepEqual(lines(hit.effects), ["step_out"], beat);
    assert.deepEqual(screens(hit.effects), [], "the screen is not told");
    const stay = play([SPOKE, ASKED, { type: "key_pressed" }, quiet(), quiet(), quiet(60), SONG_DONE, { type: "caller_interrupted" }], hit.state);
    assert.deepEqual([stay.state.beat, stay.state.paused], [beat, true]);
    assert.deepEqual(lines(stay.all), ["support", "support", "support", "support_quiet"]);
    assert.ok(!stay.all.some((e) => e.type === "end_call" || e.type === "play"));
    const back = play([{ ...SPOKE, wantsGame: true, at: 500 }], stay.state);
    assert.equal(back.state.paused, false);
    assert.equal(back.state.pausedFor, 480, "paused time does not count towards the four minutes");
    assert.ok(back.effects.length > 0);
  }
});

test("a returning caller gets a different small thing and a callback to the last one", () => {
  for (const [last, next] of [["stove", "window"], ["window", "keys"], ["keys", "stove"]]) {
    const said = play([{ ...START, lastSmallThing: last }, SPOKE, SPOKE]).effects.filter((e) => e.type === "say");
    assert.deepEqual(said.slice(1).map((e) => [e.line, e.smallThing]), [["callback", last], ["small_thing", next]]);
  }
  for (const lastSmallThing of [null, "retired-id"])
    assert.ok(!lines(play([{ ...START, lastSmallThing }, SPOKE, SPOKE]).all).includes("callback"));
});

test("detours shrink when the call runs late, then stop; other lines get brief too", () => {
  const detour = (at: number) => play([...TO.heard, { ...ASKED, at }]).effects.find((e) => e.type === "say") as any;
  assert.deepEqual([detour(50).line, detour(50).length], ["answer", "short"]);
  assert.deepEqual([detour(75).line, detour(75).length], ["answer", "brief"]);
  assert.deepEqual([detour(90).line, detour(90).length], ["react", "brief"]);
  assert.equal((play([...TO.drift, { ...SPOKE, at: 130 }]).effects.at(-1) as any).length, undefined, "the admission is never rushed");
});

test("a very late call still gets every piece and the whole song", () => {
  for (const beat of ["reached", "heard", "drift", "opinion"] as Beat[]) {
    const r = play([...TO[beat], { ...SPOKE, at: SKIP_TO_SONG[beat] }]);
    assert.deepEqual([r.state.beat, r.state.pieces], ["song", ["drums", "bass", "melody"]], beat);
    assert.equal(clips(r.effects).at(-1), "song");
  }
});

test("a hang-up rests the screen once, and nothing happens afterwards", () => {
  for (const beat of BEATS) {
    const r = play([...TO[beat], { type: "call_ended" }, SPOKE, quiet(99), { type: "distress" }]);
    assert.equal(screens(r.all).filter((e) => e.type === "goodbye").length, 1, beat);
    assert.deepEqual(r.effects, []);
  }
});

// ---- whole calls, with guessed durations (seconds) ----
const SAY = 5, BRIEF = 3, CLIP = { murmurs: 9, drums: 6, bass: 6, song: 25 };
type Caller = (s: State) => { after: number; event: Ev };
function simulate(caller: Caller) {
  let t = 0, quietSince = 0;
  let { state, effects } = step(initialState(), { at: 0, ...START });
  const all = [...effects];
  for (let i = 0; i < 200 && !state.over; i++) {
    const noise = state.beat === "noise";
    if (!noise) for (const e of effects) {
      if (e.type === "say") t += e.length === "brief" ? BRIEF : SAY;
      if (e.type === "play") t += CLIP[e.clip];
    }
    if (effects.length && !noise) quietSince = t;
    let event: Ev;
    if (state.beat === "song") event = SONG_DONE;
    else {
      const next = caller(state);
      t += next.after;
      event = next.event.type === "silence" ? quiet(t - quietSince) : next.event;
    }
    ({ state, effects } = step(state, { ...event, at: t } as GameEvent));
    all.push(...effects);
  }
  return { seconds: t, state, all };
}
const CALLERS: Record<string, Caller> = {
  silent: () => ({ after: 1, event: quiet() }),
  quick: () => ({ after: 2, event: SPOKE }),
  "asks something every time": () => ({ after: 4, event: ASKED }),
  "asks, then answers": (s) => ({ after: 5, event: s.detoured ? SPOKE : ASKED }),
  "takes 15 seconds to answer": () => ({ after: 15, event: SPOKE }),
  "rambles for 30 seconds": () => ({ after: 30, event: SPOKE }),
};
for (const [name, caller] of Object.entries(CALLERS))
  test(`whole call under four minutes with the full song: ${name}`, (t) => {
    const r = simulate(caller);
    t.diagnostic(`${name}: ${Math.round(r.seconds)}s`);
    assert.equal(r.state.over, true);
    assert.deepEqual(r.state.pieces, ["drums", "bass", "melody"]);
    assert.equal(clips(r.all).filter((c) => c === "song").length, 1);
    assert.ok(r.seconds < 240, `${r.seconds}s`);
  });

test("20,000 random events never break the rules", () => {
  let seed = 7; const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  const pool: Ev[] = [SPOKE, { ...SPOKE, remembered: true }, { ...SPOKE, wantsGame: true }, ASKED, { ...ASKED, aboutAi: true }, { type: "caller_interrupted" },
    { type: "key_pressed" }, quiet(3), quiet(), quiet(), SONG_DONE, SONG_DONE, { type: "clip_finished", clip: "murmurs" }, { type: "distress" }];
  const allowed: Record<string, string[]> = { lamps: ["lit"], piece: ["piece"], tape: ["tape"], room: ["tapes"] };
  for (let game = 0; game < 500; game++) {
    const events: Ev[] = [START]; let at = 0;
    for (let i = 0; i < 40; i++) events.push({ ...pool[rnd(pool.length)], at: (at += rnd(8)) });
    const { all } = play(events);
    const said = lines(all);
    said.forEach((l, i) => { if (l === "drift" && i + 1 < said.length) assert.ok(["admit", "step_out"].includes(said[i + 1]), said[i + 1]); });
    for (const e of all) if (e.type === "say" && (e.line === "drift" || e.line === "admit")) assert.equal(e.beat, "drift");
    for (const b of BEATS) assert.ok(all.filter((e) => e.type === "say" && e.beat === b && e.line === "answer").length <= 1);
    screens(all).forEach((e, i) => {
      assert.deepEqual([e.v, e.call, e.seq], [1, "k3f9", i]);
      assert.deepEqual(Object.keys(e).sort(), ["v", "call", "seq", "type", ...(allowed[e.type] ?? [])].sort());
    });
    if (all.some((e) => e.type === "end_call")) assert.ok(clips(all).includes("song"));
  }
});

test("the tape says how each part came back, and the screen gets it with the song", () => {
  const spoke = play(TO.song);
  assert.equal(spoke.state.tape, mark("opening", "spoke", 0) + mark("drums", "spoke", 0) + mark("bass", "spoke", 0) + mark("melody", "spoke", 0));
  const sent = screens(spoke.effects);
  assert.deepEqual(sent.slice(-2).map((e) => e.type), ["song", "tape"]);
  assert.equal((sent.at(-1) as { tape: string }).tape, spoke.state.tape);
  assert.equal(play([START, quiet(9)]).state.tape, mark("opening", "waited", 0));
  assert.equal(play([START, { type: "key_pressed" }]).state.tape, mark("opening", "key", 0));
  assert.equal(play([...TO.heard, ASKED, SPOKE]).state.tape[1], mark("drums", "asked", 0));
  assert.equal(play([...TO.heard, quiet(), quiet()]).state.tape[1], mark("drums", "waited", 0));
});

test("taking longer changes the tape, but time spent on a serious moment does not", () => {
  const quick = play([...TO.heard, { ...SPOKE, at: 5 }]).state.tape, slow = play([...TO.heard, { ...SPOKE, at: 40 }]).state.tape;
  assert.notEqual(quick, slow);
  const paused = play([...TO.heard, { type: "distress", at: 2 }, { ...SPOKE, wantsGame: true, at: 62 }, { ...SPOKE, at: 65 }]).state.tape;
  assert.equal(paused, quick);
});

test("every way to the song gives a whole tape", () => {
  const late = play([...TO.heard, { ...SPOKE, at: 130 }]);
  assert.equal(late.state.beat, "song");
  assert.ok(isTape(late.state.tape), late.state.tape);
  for (const beat of ["reached", "drift", "opinion"] as Beat[]) assert.ok(isTape(play([...TO[beat], { ...SPOKE, at: 170 }]).state.tape), beat);
  for (const beat of ["song", "remember", "goodbye"] as Beat[]) assert.ok(isTape(play([...TO[beat], ASKED, SPOKE]).state.tape), beat);
});

test("a serious moment during the noise does not count as waiting", () => {
  const back = play([START, { type: "distress", at: 1 }, { ...SPOKE, wantsGame: true, at: 100 }]).state;
  assert.equal(back.tape, mark("opening", "spoke", 1));
  assert.equal(back.beganAt, 1);
});

test("the room starts with one tape for each finished call", () => {
  assert.deepEqual(screens(play([START]).effects).map((e) => e.type), ["ring", "room", "lamps"]);
  for (const tapes of [undefined, 0, 3]) assert.equal((screens(play([{ ...START, tapes }]).effects)[1] as { tapes: number }).tapes, tapes ?? 0);
});

test("a question that ends the noise is marked as a question, about her being an AI or not", () => {
  for (const q of [ASKED, { ...ASKED, aboutAi: true }]) assert.equal(play([START, q]).state.tape, mark("opening", "asked", 0));
});
