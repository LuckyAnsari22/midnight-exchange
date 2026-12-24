/** Placeholder lines, TODO_LUCKY. They must never blame the caller or hang up on them. */
const LINES = ["I'm still here. Take your time.", "No rush. I'm not going anywhere."];

/**
 * Twilio sends nothing when a caller stays silent, so we run our own timer. After each line has
 * been said once we stay quiet too. Only the call's time limit ends a silent call.
 */
export function silenceWatch(opts: { waitMs: () => number; say: (line: string) => void }) {
  let timer: NodeJS.Timeout | undefined;
  let said = 0;
  const arm = () => {
    clearTimeout(timer);
    if (said >= LINES.length) return;
    timer = setTimeout(() => { opts.say(LINES[said++]); arm(); }, opts.waitMs());
  };
  return { arm, stop: () => clearTimeout(timer), reset: () => { said = 0; } };
}
