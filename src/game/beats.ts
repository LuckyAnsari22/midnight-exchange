/** The rules of the call. Pure: no network, no clock, no AI. See docs/CALL_SCRIPT.md. */
import { SCREEN_VERSION, type Beat, type Clip, type Effect, type GameEvent, type Line, type Piece, type ScreenBody } from "./events.ts";
import { mark, type Part, type Touch } from "./tape.ts";

const NOISE_SILENCE = 9;    // seconds of silence that end the noise
export const QUIET = 8;            // seconds of silence before she does something
const SETTLE = 2;                  // a short pause: they stopped talking, or the goodbye has landed
const LAMPS = 40, DRIFT_LAMPS = 8;

/** Seconds into the game when each beat should be done. Later than this she speaks briefly, and soon takes no detours. */
const DUE: Record<Beat, number> = { noise: 15, reached: 45, heard: 70, drift: 105, opinion: 135, song: 170, remember: 210, goodbye: 225 };
const DETOUR_CUTOFF = 15;
/** Still in one of these beats this late, there is no time for the rest: go straight to the whole song. */
export const SKIP_TO_SONG: Partial<Record<Beat, number>> = { reached: 110, heard: 120, drift: 140, opinion: 165 };
/** After this, the farewell ends the call instead of waiting for the caller's last word. */
const LAST_WORD_BY = 200;
/** Lines that are never rushed. */
const UNHURRIED: Line[] = ["admit", "i_am_ai", "step_out", "support", "support_quiet", "farewell"];

export interface State {
  started: boolean;
  over: boolean;
  beat: Beat;
  /** Where we are inside a beat that has more than one step. */
  stage: "" | "hearing" | "opening" | "small_thing" | "drifting" | "admitted";
  detoured: boolean;                 // this beat's one detour is used
  nudged: boolean;                   // this beat's one gentle line is used
  held: "" | "question" | "ai";      // asked during the song, answered after it
  paused: boolean;                   // distress: the game has stopped
  pausedAt: number;
  pausedFor: number;                 // time spent paused does not count towards the four minutes
  smallThing: string;
  lastSmallThing: string | null;
  pieces: Piece[];
  tape: string;                      // the caller's arrangement so far, one mark a part. See tape.ts
  beganAt: number;                   // when this beat began
  code: string;
  seq: number;
}

export const initialState = (): State => ({
  started: false, over: false, beat: "noise", stage: "", detoured: false, nudged: false, held: "",
  paused: false, pausedAt: 0, pausedFor: 0, smallThing: "", lastSmallThing: null, pieces: [], tape: "", beganAt: 0, code: "", seq: 0,
});

export function step(state: State, event: GameEvent): { state: State; effects: Effect[] } {
  const s: State = { ...state, pieces: [...state.pieces] };
  const effects: Effect[] = [];

  let now = event.at - s.pausedFor;

  const say = (line: Line, extra: { smallThing?: string; length?: "short" | "brief" } = {}) => {
    const rushed = now >= DUE[s.beat] && !UNHURRIED.includes(line);
    effects.push({ type: "say", beat: s.beat, line, ...extra, ...(rushed ? { length: "brief" as const } : {}) });
  };
  const play = (clip: Clip, interruptible: boolean, preemptible: boolean) => { effects.push({ type: "play", clip, interruptible, preemptible }); };
  const voice = (v: "racing" | "calm") => { effects.push({ type: "set_voice", voice: v }); };
  const screen = (body: ScreenBody) => { effects.push({ type: "screen", event: { v: SCREEN_VERSION, call: s.code, seq: s.seq++, ...body } }); };
  const done = () => ({ state: s, effects });

  const enter = (beat: Beat, stage: State["stage"] = "") => { s.beat = beat; s.stage = stage; s.detoured = false; s.nudged = false; s.beganAt = now; };
  /** One more mark on the tape: how this part came back, and how long it took. */
  const leave = (part: Part, touch: Touch) => { s.tape += mark(part, touch, now - s.beganAt); };

  // ---- moves ----
  const reach = (touch: Touch = "spoke") => { leave("opening", touch); enter("reached", "hearing"); voice("calm"); screen({ type: "reached" }); screen({ type: "lamps", lit: 1 }); };
  const open = () => { s.stage = "opening"; say("opening"); };
  const askSmallThing = () => {
    s.stage = "small_thing";
    if (s.lastSmallThing) say("callback", { smallThing: s.lastSmallThing });
    say("small_thing", { smallThing: s.smallThing });
  };
  const admit = () => { s.stage = "admitted"; voice("calm"); screen({ type: "lamps", lit: 1 }); say("admit"); };
  const earn = (piece: Piece, touch: Touch) => { s.pieces.push(piece); leave(piece, s.detoured ? "asked" : touch); if (piece !== "melody") play(piece, true, false); screen({ type: "piece", piece }); };
  // Preemptible so that a distress line can stop the song. Nothing else speaks over it.
  const playSong = () => play("song", false, true);
  const startSong = () => { enter("song"); screen({ type: "song" }); screen({ type: "tape", tape: s.tape }); playSong(); };

  /** She answers or carries on alone, then the story moves. Both paths lead to the same place. */
  const moveOn = (how: "react" | "carry", touch: Touch) => {
    say(how);
    if (s.stage === "opening") return askSmallThing();
    switch (s.beat) {
      case "reached": enter("heard"); say("question"); return;
      case "heard":
        earn("drums", touch);
        enter("drift", "drifting"); voice("racing"); screen({ type: "drift" }); screen({ type: "lamps", lit: DRIFT_LAMPS }); say("drift");
        return;
      case "drift": earn("bass", touch); enter("opinion"); say("question"); return;
      case "opinion": earn("melody", touch); startSong(); return;
    }
  };
  const recall = (remembered: boolean) => {
    say(remembered ? "remembered" : "forgot", { smallThing: s.smallThing });
    enter("goodbye"); screen({ type: "goodbye" }); say("farewell");
    if (now >= LAST_WORD_BY) endCall();
  };
  const endCall = () => { s.over = true; effects.push({ type: "end_call" }); };

  /** Any reply, of any kind. There are no wrong ones. */
  const reply = (remembered = false, touch: Touch = "spoke") => {
    if (s.beat === "noise") { reach(touch); open(); }
    else if (s.stage === "hearing") open();
    else if (s.stage === "drifting") admit();
    else if (s.beat === "remember") recall(remembered);
    else if (s.beat === "goodbye") endCall();
    else if (s.beat !== "song") moveOn("react", touch);
  };

  // ---- events ----

  if (event.type === "call_started") {
    if (s.started) return done();
    s.started = true;
    s.code = event.code;
    // An id we no longer have a line for gets no callback.
    const last = event.smallThings.indexOf(event.lastSmallThing ?? "");
    s.lastSmallThing = last >= 0 ? event.smallThings[last] : null;
    s.smallThing = event.smallThings[(last + 1) % event.smallThings.length] ?? "";
    screen({ type: "ring" }); screen({ type: "room", tapes: event.tapes ?? 0 }); screen({ type: "lamps", lit: LAMPS });
    play("murmurs", true, true);
    return done();
  }
  if (!s.started || s.over) return done();

  if (event.type === "call_ended") {
    s.over = true;
    if (s.beat !== "goodbye") screen({ type: "goodbye" }); // the screen rests; it is not told why
    return done();
  }

  if (event.type === "distress") {
    if (!s.paused) { s.paused = true; s.pausedAt = event.at; }
    s.nudged = false;
    voice("calm"); say("step_out"); // never sent to the screen
    return done();
  }

  if (s.paused) {
    if (event.type === "caller_spoke" && event.wantsGame) {
      s.paused = false; s.nudged = false; s.pausedFor += event.at - s.pausedAt; now = event.at - s.pausedFor;
      if (s.beat === "noise") { reach(); open(); }
      else if (s.stage === "hearing") open();
      else if (s.stage === "drifting") admit();
      else { say("resume"); if (s.beat === "song") playSong(); }
    } else if (event.type === "caller_asked_question" && event.aboutAi) say("i_am_ai");
    else if (event.type === "caller_spoke" || event.type === "caller_asked_question" || event.type === "key_pressed") say("support");
    else if (event.type === "silence" && event.quietFor >= QUIET && !s.nudged) { s.nudged = true; say("support_quiet"); }
    return done();
  }

  if (event.type === "clip_finished") {
    if (event.clip === "murmurs" && s.beat === "noise") { voice("racing"); say("racing"); }
    if (event.clip === "song" && s.beat === "song") {
      say("thats_it");
      if (s.held === "ai") say("i_am_ai");
      else if (s.held) say("answer", { length: "brief" });
      s.held = "";
      enter("remember"); screen({ type: "remember" }); say("question");
    }
    return done();
  }

  if (event.type === "caller_interrupted") {
    // The noise stops at once, but she waits for them to finish before she speaks.
    if (s.beat === "noise") reach();
    return done();
  }

  // Nobody talks over the song. A question waits until it ends.
  if (s.beat === "song") {
    if (event.type === "caller_asked_question" && s.held !== "ai") s.held = event.aboutAi ? "ai" : "question";
    return done();
  }

  // Always answered plainly, and never counted as the detour.
  if (event.type === "caller_asked_question" && event.aboutAi) {
    if (s.beat === "noise") reach("asked");
    if (s.stage === "hearing") open();
    if (s.stage === "drifting") admit();
    say("i_am_ai");
    return done();
  }

  if (event.type === "silence" && s.beat === "noise") {
    if (event.quietFor >= NOISE_SILENCE) { reach("waited"); say("still_there"); askSmallThing(); }
    return done();
  }

  // Far behind, for example after very long answers.
  if (now >= (SKIP_TO_SONG[s.beat] ?? Infinity)) {
    if (s.stage === "drifting") admit(); else say("carry");
    for (const piece of ["drums", "bass", "melody"] as const)
      if (!s.pieces.includes(piece)) { s.pieces.push(piece); leave(piece, "waited"); screen({ type: "piece", piece }); }
    startSong();
    return done();
  }

  switch (event.type) {
    case "caller_spoke": reply(event.remembered); break;
    case "key_pressed": reply(false, "key"); break;
    case "caller_asked_question": {
      const waiting = s.beat === "noise" || s.stage === "hearing" || s.stage === "drifting";
      if (waiting || s.detoured || now >= DUE[s.beat] + DETOUR_CUTOFF) { reply(false, "asked"); break; }
      s.detoured = true;
      say("answer", { length: "short" });
      break;
    }
    case "silence":
      if (s.stage === "hearing") { if (event.quietFor >= SETTLE) open(); }
      else if (s.beat === "goodbye") { if (event.quietFor >= SETTLE) endCall(); }
      else if (event.quietFor < QUIET) break;                                       // 1. wait
      else if (s.stage === "drifting") { s.nudged = true; admit(); }                // 2. here, the admission is the gentle line
      else if (!s.nudged) { s.nudged = true; say("nudge"); }                        // 2. one gentle line
      else if (s.beat === "remember") recall(false);                                // 3. she carries on herself
      else moveOn("carry", "waited");
      break;
  }
  return done();
}
