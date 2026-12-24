import type { Store, Caller } from "../store/store.ts";

/**
 * Demo mode: a second number (webhook /twiml?demo=1) drops a fresh caller into "call 3" with two
 * clues, so a judge hears the payoff without placing three calls. Disclosed in the README.
 */
export function seedDemo(store: Store, c: Caller) {
  if (c.callCount >= 2) return;
  c.callCount = 2;
  c.trust = 0.6;
  c.nameGiven ??= "Sam";
  store.addClaim(c, "the lamp burned blue the night of the flood", false);
  for (const id of ["cut_inside", "key_time"]) store.addClue(c, id);
  c.summary = "Sam swore the lamp burned blue on the night of the flood. Dot knows it did not.";
  store.save();
}
