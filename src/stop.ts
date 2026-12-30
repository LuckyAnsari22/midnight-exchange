/** Stopping without cutting anyone off: let calls finish for a while, then save the rest and hand them back to Twilio. */
export interface Stopping { inProgress: () => number; handOver: () => void; seconds: number; exit: () => void; wait?: (ms: number) => Promise<unknown> }

export function createStop(o: Stopping) {
  const wait = o.wait ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  let stopping = false;
  return {
    /** True from the moment the host asks us to stop. New callers hear that the line is busy. */
    stopping: () => stopping,
    async stop() {
      if (stopping) return;
      stopping = true;
      for (let left = o.seconds * 1000; left > 0 && o.inProgress(); left -= 250) await wait(250);
      if (o.inProgress()) { o.handOver(); await wait(500); } // long enough for the goodbyes to leave
      o.exit();
    },
  };
}
