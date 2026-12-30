/** What goes into and comes out of the beat rules. Nothing here may carry a caller's words. */

export type Beat = "noise" | "reached" | "heard" | "drift" | "opinion" | "song" | "remember" | "goodbye";
export type Piece = "drums" | "bass" | "melody";
/** The melody has no clip of its own: winning it starts the whole song. */
export type Clip = "murmurs" | "drums" | "bass" | "song";

/** `at` is seconds since the call started. The rules never read a clock themselves. */
export type GameEvent = { at: number } & (
  /** `code` is random and made for the screen. `lastSmallThing` is the id saved from the previous call.
   * `tapes`: how many are already on her shelf. */
  | { type: "call_started"; code: string; smallThings: string[]; lastSmallThing?: string | null; tapes?: number }
  /** `remembered` matters only in the remember beat, `wantsGame` only after distress. */
  | { type: "caller_spoke"; remembered?: boolean; wantsGame?: boolean }
  /** The caller has started talking. Their words follow as caller_spoke or caller_asked_question. */
  | { type: "caller_interrupted" }
  | { type: "key_pressed" }
  /** `quietFor`: seconds since either of them last made a sound. During the noise, since the call started. */
  | { type: "silence"; quietFor: number }
  | { type: "clip_finished"; clip: Clip }
  | { type: "caller_asked_question"; aboutAi?: boolean }
  | { type: "distress" }
  | { type: "call_ended" }
);

/** Which line to say. The words come from content/ or Claude, never from the rules. */
export type Line =
  | "racing"        // noise: too many thoughts, too fast
  | "opening"       // reached: "Oh. You stopped it. Who's this?"
  | "still_there"   // reached, after silence: "You're still there. Okay."
  | "callback"      // reached: one line about last call's small thing
  | "small_thing"   // reached: asks them to hold one small thing
  | "question"      // heard, opinion, remember: the beat's question
  | "drift" | "admit"
  | "react"         // a short, warm answer to whatever they said
  | "answer"        // the one detour
  | "i_am_ai"
  | "nudge" | "carry"                       // silence: the gentle line, then she goes on herself
  | "thats_it"                              // after the song
  | "remembered" | "forgot"
  | "farewell"
  | "step_out" | "support" | "support_quiet" // distress: she drops the act
  | "resume";

export const SCREEN_VERSION = 1;
export type ScreenBody =
  | { type: "ring" | "reached" | "drift" | "song" | "remember" | "goodbye" }
  /** Tapes on the shelf before this call. Her room has one more thing in it for each. */
  | { type: "room"; tapes: number }
  | { type: "lamps"; lit: number }
  | { type: "piece"; piece: Piece }
  /** The caller's own arrangement. It says nothing about who they are. */
  | { type: "tape"; tape: string };
export type ScreenEvent = { v: typeof SCREEN_VERSION; call: string; seq: number } & ScreenBody;

export type Effect =
  /** `length`: "short" for a detour, "brief" when the call is running late. */
  | { type: "say"; beat: Beat; line: Line; smallThing?: string; length?: "short" | "brief" }
  /** `interruptible`: the caller's voice stops it. `preemptible`: her next line stops it. */
  | { type: "play"; clip: Clip; interruptible: boolean; preemptible: boolean }
  | { type: "set_voice"; voice: "racing" | "calm" }
  | { type: "screen"; event: ScreenEvent }
  | { type: "end_call" };
