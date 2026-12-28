/** Turn what a caller said into an event for the rules. Pure. The words stop here. */
import { soundsDistressed } from "../safety/distress.ts";
import type { State } from "./beats.ts";
import type { GameEvent } from "./events.ts";

type Heard = Pick<Extract<GameEvent, { type: "caller_spoke" }>, "type" | "remembered" | "wantsGame"> | { type: "caller_asked_question"; aboutAi?: boolean } | { type: "distress" };

const ABOUT_AI = /\b(are you|is this|is that|you're|you are|am i (talking|speaking) (to|with))\b.{0,25}\b(ai|a\.i|artificial|robot|bot|real|human|machine|computer|recording|automated|chatgpt)\b/;
const QUESTION = /\?\s*$|^(what|who|who's|what's|why|how|when|where|which|are you|is (this|that|it)|do you|did you|can you|can i|could you|will you)\b/;
const BACK_TO_GAME = /\b(back to|continue|resume|finish|play|hear)\b.{0,15}\b(song|game|story|music)\b|^(ok(ay)?,? |yes,? |let's |please )*(continue|keep going|carry on|keep playing)\b/;
const REFUSES = /\b(no|not|stop|don't|do not|can't|cannot|never)\b/;

export function listen(words: string, state: State, listenFor: string[]): Heard {
  const t = words.trim().toLowerCase().replace(/’/g, "'");
  if (soundsDistressed(t)) return { type: "distress" };
  if (ABOUT_AI.test(t)) return { type: "caller_asked_question", aboutAi: true };
  if (state.paused) return { type: "caller_spoke", wantsGame: BACK_TO_GAME.test(t) && !REFUSES.test(t) };
  if (state.beat === "remember") {
    const remembered = listenFor.some((w) => new RegExp(`\\b${w}`).test(t));
    if (remembered || !QUESTION.test(t)) return { type: "caller_spoke", remembered }; // "The stove?" is an answer
  }
  return QUESTION.test(t) ? { type: "caller_asked_question" } : { type: "caller_spoke" };
}
