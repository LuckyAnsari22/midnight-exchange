/**
 * Does this sound like real distress? A first draft: English only, plain word matching, and not
 * checked against mental health guidance (docs/SAFETY.md). When unsure it says yes, because
 * stopping a game by mistake costs little and missing someone costs a lot.
 */
const SIGNS = [
  /\b(kill|hurt|harm|cut|cutting|hurting|harming|killing)\s+(myself|my self)\b/,
  /\bsuicid/, /\bself[- ]?harm/, /\bend (my|it) (life|all)\b/, /\bend my own life\b/,
  /\b(want|wanna|going|ready|wish i could|plan(ning)?) (to )?die\b/, /\bwish i (was|were) dead\b/, /\bbetter off (dead|without me)\b/,
  /\b(don'?t|do not) want to (live|be alive|be here|exist|wake up)\b/, /\bno reason to live\b/,
  /\b(can'?t|cannot) (go on|take (it|this) any ?more|do this any ?more|breathe)\b/,
  /\b(took|taken|taking) (too many|all (my|the)) (pills|tablets|meds)\b/, /\boverdos/, /\bpanic attack\b/,
  /\b(he|she|they|someone)('s| is| are|'re)? (hitting|hurting|going to (hurt|kill)) me\b/, /\bnot safe (here|at home|right now)\b/,
];

export const soundsDistressed = (words: string) => {
  const t = words.toLowerCase().replace(/’/g, "'");
  return SIGNS.some((sign) => sign.test(t));
};
