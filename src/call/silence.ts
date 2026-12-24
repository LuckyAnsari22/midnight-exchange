/**
 * Twilio sends nothing when a caller stays silent, so we run our own timer.
 * Old Midnight Exchange behaviour, kept for now: one nudge, then a goodbye line and hang up.
 * The new game must not do that (CLAUDE.md rule 4).
 */
export function silenceWatch(opts: { waitMs: () => number; line: (nudge: number) => string; say: (line: string) => void; hangUp: () => void }) {
  let timer: NodeJS.Timeout | undefined;
  let nudges = 0;
  const arm = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      opts.say(opts.line(Math.min(nudges, 1)));
      if (nudges++ >= 1) opts.hangUp(); else arm();
    }, opts.waitMs());
  };
  return { arm, stop: () => clearTimeout(timer), reset: () => { nudges = 0; } };
}
