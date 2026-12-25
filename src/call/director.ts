/**
 * Runs one call: feeds the rules, speaks their effects, and keeps time. Used by real calls
 * (session.ts) and the terminal (scripts/chat.ts). It holds the caller's words only in memory.
 */
import { initialState, step, type State } from "../game/beats.ts";
import type { Beat, Clip, Effect, GameEvent, ScreenEvent } from "../game/events.ts";
import { listen } from "../game/listen.ts";
import { script, SMALL_THINGS } from "../content.ts";
import type { Msg } from "../character/llm.ts";
import { isClaudeLine, type Request } from "../character/prompt.ts";

export interface Output {
  /** `preemptible`: her next line replaces this one, instead of waiting for it. */
  say(token: string, last: boolean, preemptible: boolean): void;
  play(clip: Clip, options: { interruptible: boolean; preemptible: boolean }): void;
  voice(voice: "racing" | "calm"): void;
  screen(event: ScreenEvent): void;
  end(): void;
  /** The beat her next words belong to. Only the terminal shows it. */
  beat?(beat: Beat): void;
}
/** Claude writes one reply to what the caller just said. `onText` gets it as it arrives. */
export type Writer = (opts: { history: Msg[]; request: Request; onText: (t: string) => void; signal: AbortSignal }) => Promise<void>;

export interface DirectorOptions {
  out: Output;
  write: Writer | null;                 // null: every line is the fixed one
  now: () => number;                    // seconds since the call started
  code: string;                         // random, for the screen
  lastSmallThing: string | null;
  secondsPerChar: number;               // how long her speech takes, a guess until we hear a live call
  clipSeconds: Record<Clip, number>;
  limitSeconds: number;
}

type Cue = { startAt?: number; offset?: number } & (
  | { type: "say"; beat: Beat; text: string; claude?: Request }
  | Extract<Effect, { type: "play" | "set_voice" }>
);
type NoTime<T> = T extends unknown ? Omit<T, "at"> : never;

const RETRY_AFTER = 2;                  // quiet seconds before she repeats a line that was cut off
const GONE_QUIET = 300;                 // after distress, this much silence means nobody is there

export function createDirector(o: DirectorOptions) {
  let state: State = initialState();
  const history: Msg[] = [];
  let speaking: Msg | null = null;      // her current turn, which an interruption cuts short
  let cues: Cue[] = [];                 // what her current turn is made of
  let lost: Cue[] = [];                 // lines an interruption stopped the caller from hearing
  let writing: AbortController | null = null;
  let work: Promise<void> = Promise.resolve();
  let busyUntil = 0;                    // when her voice or a clip should finish
  let lastSound = 0;                    // when the caller last made a sound
  let clip: { clip: Clip; endsAt: number } | null = null;
  let ending = false, ended = false;
  let shown: Beat | null = null;

  const smallThing = () => SMALL_THINGS.find((t) => t.id === state.smallThing);
  const unheard = (c: Cue) => c.startAt === undefined || c.startAt > o.now();

  async function perform(next: Cue[]) {
    writing?.abort();
    const mine = (writing = new AbortController());
    const turn: Msg = { role: "assistant", content: "" };
    const asked = [...history];
    history.push(turn);
    speaking = turn; cues = next; lost = [];
    let open = false;
    const preemptible = state.beat === "noise"; // so silence can cut her racing thoughts short
    const speak = (t: string) => {
      turn.content += t; o.out.say(t, false, preemptible); open = true;
      busyUntil = Math.max(busyUntil, o.now()) + t.length * o.secondsPerChar;
    };
    const close = () => { if (open) o.out.say("", true, preemptible); open = false; };

    const show = (beat: Beat) => { if (o.out.beat && beat !== shown) { close(); shown = beat; o.out.beat(beat); } };
    const answering = asked.at(-1)?.role === "user"; // after a key press there are no words to reply to

    for (const cue of next) {
      if (cue.type === "say") show(cue.beat);
      else if (cue.type === "play" && cue.clip === "murmurs") show("noise");
      else if (cue.type === "play" && cue.clip === "song") show("song");
      if (cue.type === "say") {
        if (open) speak(" ");
        cue.startAt = Math.max(busyUntil, o.now()); cue.offset = turn.content.length;
        if (cue.claude && o.write && answering) {
          const before = turn.content.length;
          try {
            await o.write({ history: asked, request: cue.claude, signal: mine.signal, onText: (t) => { if (!mine.signal.aborted) speak(t); } });
          } catch (e: any) {
            if (!mine.signal.aborted) console.error("llm error", e?.status ?? e?.name); // never the message: it could quote the caller
          }
          if (mine.signal.aborted) return;
          if (turn.content.length === before) speak(cue.text);
        } else speak(cue.text);
      } else {
        close();
        cue.startAt = Math.max(busyUntil, o.now()); cue.offset = turn.content.length;
        if (cue.type === "set_voice") o.out.voice(cue.voice);
        else {
          o.out.play(cue.clip, cue);
          busyUntil = cue.startAt + o.clipSeconds[cue.clip];
          if (cue.clip === "murmurs" || cue.clip === "song") clip = { clip: cue.clip, endsAt: busyUntil };
        }
      }
    }
    close();
    writing = null;
  }

  const toCue = (e: Effect): Cue[] => {
    if (e.type === "play" || e.type === "set_voice") return [{ ...e }];
    if (e.type !== "say") return [];
    const { beat, line, length } = e;
    return [{ type: "say", beat, text: script(beat, line, e.smallThing), ...(isClaudeLine(line) ? { claude: { beat, line, length } } : {}) }];
  };

  function apply(event: NoTime<GameEvent>) {
    const was = state.beat;
    const result = step(state, { ...event, at: o.now() } as GameEvent);
    state = result.state;
    for (const e of result.effects) if (e.type === "screen") o.out.screen(e.event);
    if (result.effects.some((e) => e.type === "end_call")) ending = true;
    // Leaving the noise, or stepping out of the game, stops whatever was playing.
    if ((was === "noise" && state.beat !== "noise") || event.type === "distress") { busyUntil = o.now(); clip = null; }
    const next = result.effects.flatMap(toCue);
    if (!next.length) return;
    const dropped = event.type === "distress" ? [] : [...lost, ...(writing ? cues.filter((c) => c.startAt === undefined) : [])];
    work = perform([...next, ...dropped]);
  }

  return {
    get state() { return state; },
    /** Resolves when she has finished writing her current turn. */
    idle: () => work,
    start() { apply({ type: "call_started", code: o.code, smallThings: SMALL_THINGS.map((t) => t.id), lastSmallThing: o.lastSmallThing }); },

    /** The caller finished saying something. */
    words(text: string) {
      if (ended || !text.trim()) return;
      lastSound = o.now();
      history.push({ role: "user", content: text });
      const event = listen(text, state, smallThing()?.listenFor ?? []);
      if (ending) {
        if (event.type !== "distress") return;
        ending = false; state = { ...state, over: false }; // safety beats the goodbye
      }
      const always = event.type === "distress" || state.paused || state.beat === "noise" || (event.type === "caller_asked_question" && event.aboutAi);
      if (always) return apply(event);
      // They can't answer something they haven't heard yet, so this doesn't move the story on.
      if (lost.length) { work = perform(lost); return; }
      if (cues.some((c) => !(c.type === "say" && c.claude) && unheard(c))) return;
      apply(event);
    },

    /** The caller spoke over her. `heard` is how much of her turn Twilio says they heard. */
    interrupted(heard?: string) {
      if (ended) return;
      lastSound = o.now();
      writing?.abort(); writing = null;
      const cutOff = cues.filter((c) => !(c.type === "say" && c.claude) &&
        (c.type === "say" && heard !== undefined && c.offset !== undefined ? c.offset >= Math.max(1, heard.trim().length) : unheard(c)));
      if (speaking && heard !== undefined) speaking.content = heard.trim();
      speaking = null; cues = [];
      if (state.beat === "noise") return apply({ type: "caller_interrupted" });
      if (state.paused || ending) { busyUntil = o.now(); return; }
      lost.push(...cutOff);
      const songPlaying = clip?.clip === "song" && !lost.some((c) => c.type === "play" && c.clip === "song");
      if (!songPlaying) { busyUntil = o.now(); clip = null; }
    },

    key() { if (!ended && !ending) { lastSound = o.now(); if (lost.length) work = perform(lost); else apply({ type: "key_pressed" }); } },
    /** The caller is there but hasn't said anything yet, such as typing, or coming back after a drop. */
    stir() { lastSound = o.now(); },

    /** Call a few times a second. Everything that depends on time happens here. */
    tick() {
      const now = o.now();
      if (ended || writing) return;
      if (now - state.pausedFor >= o.limitSeconds && !state.paused && !ending) {
        ending = true; busyUntil = now; clip = null;
        work = perform([{ type: "say", beat: state.beat, text: script(state.beat, "time_up") }]);
        return;
      }
      if (clip && now >= clip.endsAt) { const done = clip.clip; clip = null; return apply({ type: "clip_finished", clip: done }); }
      if (state.beat === "noise" && !state.paused && !ending) return apply({ type: "silence", quietFor: now - lastSound });
      if (now < busyUntil) return;
      if (ending) { ended = true; o.out.end(); return; }
      const quietFor = now - Math.max(lastSound, busyUntil);
      if (state.paused && quietFor >= GONE_QUIET) { ending = true; return; }
      if (lost.length) { if (quietFor >= RETRY_AFTER) work = perform(lost); return; }
      apply({ type: "silence", quietFor });
    },

    hangUp() { if (ended && state.over) return; ended = true; writing?.abort(); apply({ type: "call_ended" }); },
  };
}
export type Director = ReturnType<typeof createDirector>;
