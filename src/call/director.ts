/**
 * Runs one call: feeds the rules, speaks their effects, and keeps time. Used by real calls
 * (session.ts) and the terminal (scripts/chat.ts). It holds the caller's words only in memory.
 *
 * It sends one thing at a time (some speech, or one clip) and waits until that has finished playing.
 * So nothing old is ever queued at Twilio, and a newer turn can always replace what is playing.
 */
import { initialState, step, type State } from "../game/beats.ts";
import type { Beat, Clip, Effect, GameEvent, ScreenEvent } from "../game/events.ts";
import { listen } from "../game/listen.ts";
import { script, SMALL_THINGS } from "../content.ts";
import type { Msg } from "../character/llm.ts";
import { isClaudeLine, type Request } from "../character/prompt.ts";

export interface Output {
  /** A new turn: anything not yet sent from the last one is out of date. */
  turn?(): void;
  say(token: string, last: boolean): void;
  play(clip: Clip, interruptible: boolean): void;
  /** Stop whatever is playing, now. */
  hush(): void;
  voice(voice: "racing" | "calm"): void;
  screen(event: ScreenEvent): void;
  end(): void;
  /** The beat her next words belong to. Only the terminal shows it. */
  beat?(beat: Beat): void;
}
/** Claude writes one reply to what the caller just said. `onText` gets it as it arrives. */
export type Writer = (opts: { history: Msg[]; request: Request; onText: (t: string) => void; signal: AbortSignal }) => Promise<void>;
/** Claude's own judgement: do the caller's last few turns sound like real distress? */
export type Judge = (recent: string[]) => Promise<boolean>;

export interface DirectorOptions {
  out: Output;
  write: Writer | null;                 // null: every line is the fixed one
  judge: Judge | null;
  now: () => number;                    // seconds since the call started
  code: string;                         // random, for the screen
  lastSmallThing: string | null;
  tapes?: number;                       // already on her shelf
  clipSeconds: Record<Clip, number | null>; // null: no such clip, so she has a line for it
  limitSeconds: number;
}

type Say = { type: "say"; beat: Beat; text: string; claude?: Request; ends?: "song"; offset?: number; again?: boolean };
type Cue = Say | Extract<Effect, { type: "play" | "set_voice" }>;
type NoTime<T> = T extends unknown ? Omit<T, "at"> : never;
/** What the caller is hearing, or about to hear. */
type Playing = { cues: Cue[]; sentAt: number } & (
  | { clip: Clip; endsAt: number }
  | { clip: null; closed: boolean; begun: boolean; quietAt: number | null }
);

const THINK_AFTER = 2.5;                // Claude is slow: she says a line while she thinks
const CLAUDE_PATIENCE = 6;              // nothing new from Claude for this long: use the fixed line
const SETTLED = 0.5;                    // her voice has stopped this long: she really has finished
const NO_SIGNAL = 10;                   // Twilio never said she started: allow this long for each line
const NO_END = 30;                      // it said she started, but never that she stopped
const CLIP_LOAD = 1;                    // time for Twilio to fetch a clip
const RETRY_AFTER = 2;                  // quiet seconds before she repeats a line that was cut off
const FIRST_SOUND = 1.5;                // without those messages: she is surely audible by now
const LONGEST_TURN = 30;                // a caller "still talking" longer than this is a missed message
const GONE_QUIET = 300;                 // after distress, this much silence means nobody is there

/** Where `text` ends inside `all`, or -1. */
const endOf = (all: string, text: string, from = 0) => {
  const t = text.trim(); if (!t) return -1;
  const i = all.indexOf(t, from) >= 0 ? all.indexOf(t, from) : all.indexOf(t);
  return i < 0 ? -1 : i + t.length;
};

export function createDirector(o: DirectorOptions) {
  let state: State = initialState();
  const history: Msg[] = [];
  let queue: Cue[] = [];                // the rest of her turn, not sent yet
  let playing: Playing | null = null;
  let lost: Cue[] = [];                 // lines an interruption stopped the caller from hearing
  let turn: Msg | null = null;          // what she says in this turn
  let heardTo = 0;                      // how much of it the caller has heard
  let previous: { msg: Msg; full: string } | null = null;
  let answering = false;                // this turn replies to words. After a key press there are none.
  let writing: AbortController | null = null;
  let signals = false;                  // Twilio does tell us when she starts, stops, and what was played
  let waiting: { since: number; thought: boolean; giveUp: () => void } | null = null;
  let work: Promise<void> = Promise.resolve();
  let finishedAt = 0;                   // when her voice or a clip last finished
  let lastSound = 0;                    // when the caller last made a sound
  let talkingSince: number | null = null;
  let recent: string[] = [], watch = 0; // for Claude's judgement
  let ending = false, ended = false;
  let shown: Beat | null = null;

  const smallThing = () => SMALL_THINGS.find((t) => t.id === state.smallThing);
  const show = (beat: Beat) => { if (o.out.beat && beat !== shown) { shown = beat; o.out.beat(beat); } };
  const songOn = () => playing?.clip === "song";
  /** She has something to say, but the caller can't have heard any of it yet. */
  const silentSoFar = () => playing?.clip === null && !playing.begun && (signals || !!writing || o.now() - playing.sentAt < FIRST_SOUND);
  /** They answered and Twilio didn't stop her, so she had already finished. */
  const surelyFinished = () => playing?.clip === null && playing.closed && (playing.quietAt !== null || (!signals && !silentSoFar()));
  const started = (c: Cue): c is Say & { offset: number } => c.type === "say" && c.offset !== undefined && playing?.clip === null && (c.offset < heardTo || (playing.begun && c === playing.cues[0]));
  /** Has the caller heard enough of this line? Half will do, and she says a line at most twice. */
  const heard = (c: Cue) => started(c) && (!!c.claude || !!c.again || heardTo <= c.offset || heardTo - c.offset >= c.text.length / 2);
  const waitsToBeHeard = (c: Cue) => c.type !== "set_voice" && !(c.type === "say" && c.claude);

  // ---- speaking ----

  /** Stop her turn here, and keep only what the caller heard of it. Returns the cues they didn't hear. */
  function cut(): Cue[] {
    writing?.abort(); writing = null; waiting = null;
    const unheard = [
      ...(playing?.clip === null ? playing.cues.filter((c) => !heard(c)) : []),
      ...queue,
    ];
    for (const c of playing?.cues ?? []) if (c.type === "say" && started(c)) c.again = true;
    if (turn) { previous = { msg: turn, full: turn.content }; turn.content = turn.content.slice(0, heardTo).trim(); }
    if (playing) finishedAt = o.now();
    turn = null; heardTo = 0; playing = null; queue = [];
    return unheard;
  }

  function perform(cues: Cue[]) {
    cut(); lost = [];
    o.out.turn?.();
    answering = history.filter((m) => m.content).at(-1)?.role === "user";
    queue = cues;
    pump();
  }

  /** Send the next thing, if nothing is playing. */
  function pump() {
    while (!playing && queue.length) {
      const cue = queue[0];
      if (cue.type === "say") {
        const n = queue.findIndex((c) => c.type !== "say");
        const group = queue.splice(0, n < 0 ? queue.length : n) as Say[];
        work = speakAll(group);
        return;
      }
      queue.shift();
      if (cue.type === "set_voice") { o.out.voice(cue.voice); continue; } // always between replies
      if (cue.clip === "murmurs") show("noise");
      if (cue.clip === "song") show("song");
      const seconds = o.clipSeconds[cue.clip];
      if (seconds === null) return apply({ type: "clip_finished", clip: cue.clip }); // only murmurs: the others have a line
      o.out.play(cue.clip, cue.interruptible);
      playing = { cues: [cue], sentAt: o.now(), clip: cue.clip, endsAt: o.now() + seconds + CLIP_LOAD };
    }
  }

  async function speakAll(cues: Say[]) {
    const asked = [...history];
    if (!turn) history.push(turn = { role: "assistant", content: "" });
    const mine = (writing = new AbortController()), msg = turn;
    const item: Playing = (playing = { cues, sentAt: o.now(), clip: null, closed: false, begun: false, quietAt: null });
    let open = false;
    const speak = (t: string) => { msg.content += t; item.quietAt = null; o.out.say(t, false); open = true; };
    const close = () => { if (open) o.out.say("", true); open = false; };

    for (const cue of cues) {
      if (o.out.beat && cue.beat !== shown) close();
      show(cue.beat);
      if (msg.content && !/\s$/.test(msg.content)) { if (open) speak(" "); else msg.content += " "; }
      cue.offset = msg.content.length;
      if (cue.claude && o.write && answering) {
        const own = new AbortController(); let wrote = false;
        const stop = () => own.abort();
        mine.signal.addEventListener("abort", stop);
        const gaveUp = new Promise<void>((done) => { waiting = { since: o.now(), thought: false, giveUp: () => { own.abort(); done(); } }; });
        thinkAloud = () => { if (!wrote) speak(`${script(cue.beat, "thinking")} `); };
        const reply = o.write({
          history: asked, request: cue.claude, signal: own.signal,
          onText: (t) => { if (!own.signal.aborted) { wrote = true; if (waiting) { waiting.since = o.now(); waiting.thought = true; } speak(t); } },
        }).catch((e: any) => {
          if (!own.signal.aborted) console.error("llm error", e?.status ?? e?.name); // never the message: it could quote the caller
        });
        await Promise.race([reply, gaveUp, new Promise<void>((done) => mine.signal.addEventListener("abort", () => done()))]);
        if (mine.signal.aborted) return;
        own.abort(); waiting = null;
        if (!wrote) speak(cue.text);
      } else speak(cue.text);
    }
    close();
    item.closed = true; writing = null;
    item.sentAt = o.now();
  }
  let thinkAloud = () => {};

  /** What was playing has finished. */
  function finish() {
    const done = playing; if (!done) return;
    if (done.clip === null && turn) heardTo = turn.content.length;
    playing = null; finishedAt = o.now();
    const over = done.clip ?? (done.cues.some((c) => c.type === "say" && c.ends) ? "song" : null);
    if (over === "murmurs" || over === "song") apply({ type: "clip_finished", clip: over });
    else pump();
  }

  const toCue = (e: Effect): Cue[] => {
    if (e.type === "set_voice") return [{ ...e }];
    if (e.type === "play") {
      if (o.clipSeconds[e.clip] !== null || e.clip === "murmurs") return [{ ...e }];
      return [missing(e.clip)];
    }
    if (e.type !== "say") return [];
    const { beat, line, length } = e;
    return [{ type: "say", beat, text: script(beat, line, e.smallThing), ...(isClaudeLine(line) ? { claude: { beat, line, length } } : {}) }];
  };
  const missing = (clip: Clip): Say => clip === "song"
    ? { type: "say", beat: "song", text: script("song", "missing_song"), ends: "song" }
    : { type: "say", beat: shown ?? state.beat, text: script(state.beat, "missing_piece") };

  // ---- the story ----

  function apply(event: NoTime<GameEvent>) {
    const was = state.beat;
    const result = step(state, { ...event, at: o.now() } as GameEvent);
    state = result.state;
    // Leaving the noise, or stepping out of the game, silences her before anything else happens.
    if ((was === "noise" && state.beat !== "noise") || event.type === "distress") { cut(); o.out.hush(); }
    for (const e of result.effects) if (e.type === "screen") o.out.screen(e.event);
    if (result.effects.some((e) => e.type === "end_call")) ending = true;
    const next = result.effects.flatMap(toCue);
    if (!next.length) return;
    const dropped = event.type === "distress" || state.paused ? [] : [...lost, ...queue];
    perform([...next, ...dropped]);
  }

  function distress() {
    if (ended) return;
    if (ending) { ending = false; state = { ...state, over: false }; } // safety beats the goodbye
    recent = []; watch++;
    apply({ type: "distress" });
  }
  /** The second look. She doesn't wait for it, but a yes stops the game whenever it comes. */
  function askJudge(words: string) {
    if (!o.judge || state.paused) return;
    recent = [...recent, words].slice(-3);
    const mine = watch;
    o.judge(recent).then((yes) => { if (yes && mine === watch && !state.paused) distress(); },
      (e) => console.error("distress check error", e?.status ?? e?.name));
  }

  return {
    get state() { return state; },
    get history() { return history; },
    /** Resolves when she has finished writing what she is saying now. */
    idle: () => work,
    start() { apply({ type: "call_started", code: o.code, smallThings: SMALL_THINGS.map((t) => t.id), lastSmallThing: o.lastSmallThing, tapes: o.tapes }); },

    // ---- the caller ----

    /** They have started making sound, or stopped. Their words come later. */
    talking(on: boolean) {
      if (ended) return;
      lastSound = o.now();
      talkingSince = on ? talkingSince ?? o.now() : null;
      if (!on || ending || state.paused) return;
      if (state.beat === "noise") return apply({ type: "caller_interrupted" });
      // They have more to say, and she hasn't made a sound yet: she waits, then answers all of it.
      if (silentSoFar()) { lost = cut(); o.out.turn?.(); o.out.hush(); }
    },
    /** They finished saying something. */
    words(text: string) {
      if (ended || !text.trim()) return;
      lastSound = o.now(); talkingSince = null;
      const event = listen(text, state, smallThing()?.listenFor ?? []);
      history.push({ role: "user", content: text });
      if (event.type === "distress") return distress();
      askJudge(text);
      if (ending) return;
      const always = state.paused || state.beat === "noise" || (event.type === "caller_asked_question" && event.aboutAi);
      if (always) return apply(event);
      if (songOn()) return apply(event); // the rules hold a question until it ends
      // They can't answer something they haven't heard yet, so this doesn't move the story on.
      if (lost.length) return perform(lost);
      if (surelyFinished()) finish();
      if (silentSoFar() && (writing || queue.length || playing!.cues.some(waitsToBeHeard))) return perform(cut());
      if (queue.some(waitsToBeHeard) || (playing?.clip === null && playing.cues.some((c) => waitsToBeHeard(c) && !heard(c)))) return;
      apply(event);
    },
    /** They spoke over her and Twilio stopped her. `said` is what Twilio says they heard. */
    interrupted(said?: string) {
      if (ended) return;
      lastSound = o.now();
      if (songOn()) return; // it plays on
      const begun = playing?.clip === null && playing.begun;
      if (said !== undefined && previous && !begun && endOf(turn?.content ?? "", said) < 0 && endOf(previous.full, said) >= 0) {
        previous.msg.content = previous.full.slice(0, endOf(previous.full, said)).trim(); // about her last turn: she has already moved on
        return;
      }
      if (turn && said !== undefined) {
        const end = endOf(turn.content, said, playing?.cues[0]?.type === "say" ? playing.cues[0].offset : 0);
        if (end >= 0) heardTo = end;
        else { turn.content = said + turn.content.slice(said.length); heardTo = said.length; } // Twilio may spell it differently
      }
      const unheard = cut();
      o.out.turn?.();
      if (state.beat === "noise") return apply({ type: "caller_interrupted" });
      if (state.paused || ending) return;
      lost.push(...unheard.filter((c) => c.type !== "say" || !c.claude));
    },
    key() {
      if (ended || ending) return;
      lastSound = o.now();
      if (state.beat === "noise" || state.paused || songOn()) return apply({ type: "key_pressed" });
      if (playing) { lost.push(...cut()); o.out.turn?.(); o.out.hush(); }
      if (lost.some(waitsToBeHeard)) perform(lost); else apply({ type: "key_pressed" });
    },
    /** They are there but haven't said anything yet, such as typing, or coming back after a drop. */
    stir() { lastSound = o.now(); },

    // ---- what Twilio says about her voice ----

    speaking(on: boolean) {
      signals = true;
      if (playing?.clip !== null) return;
      if (on) { playing.begun = true; playing.quietAt = null; }
      else if (playing.begun) playing.quietAt = o.now();
    },
    played(text: string) {
      signals = true;
      if (playing?.clip !== null || !turn) return;
      const end = endOf(turn.content, text, heardTo);
      if (end < 0) return;
      heardTo = Math.max(heardTo, end); playing.begun = true;
      if (playing.closed && heardTo >= turn.content.trimEnd().length) finish();
    },
    /** Twilio couldn't play the clip: she says its line instead. */
    clipFailed() {
      if (!playing?.clip) return;
      const { clip } = playing;
      playing = null;
      if (clip === "murmurs") return apply({ type: "clip_finished", clip });
      queue.unshift(missing(clip)); pump();
    },

    /** Call a few times a second. Everything that depends on time happens here. */
    tick() {
      const now = o.now();
      if (ended) return;
      if (talkingSince !== null) { if (now - talkingSince < LONGEST_TURN) lastSound = now; else talkingSince = null; }
      if (waiting) {
        if (!waiting.thought && now - waiting.since >= THINK_AFTER) { waiting.thought = true; thinkAloud(); }
        if (now - waiting.since >= CLAUDE_PATIENCE) waiting.giveUp();
      }
      if (now - state.pausedFor >= o.limitSeconds && !state.paused && !ending) {
        ending = true;
        return perform([{ type: "say", beat: state.beat, text: script(state.beat, "time_up") }]);
      }
      if (playing?.clip) { if (now >= playing.endsAt) return finish(); }
      else if (playing?.clip === null && playing.closed) {
        if (playing.quietAt !== null ? now - playing.quietAt >= SETTLED : now - playing.sentAt >= (playing.begun ? NO_END : NO_SIGNAL * playing.cues.length)) return finish();
      }
      if (state.beat === "noise" && !state.paused && !ending) return apply({ type: "silence", quietFor: now - lastSound });
      if (playing || queue.length) return;
      if (ending) { ended = true; o.out.end(); return; }
      const quietFor = now - Math.max(lastSound, finishedAt);
      if (state.paused && quietFor >= GONE_QUIET) { ending = true; return; }
      if (lost.length) { if (quietFor >= RETRY_AFTER) perform(lost); return; }
      apply({ type: "silence", quietFor });
    },

    hangUp() { if (ended && state.over) return; ended = true; cut(); apply({ type: "call_ended" }); },
  };
}
export type Director = ReturnType<typeof createDirector>;
