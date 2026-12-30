// Whole calls on the real server: what ends up on the shelf, and what the screen is told.
import { test } from "node:test";
import assert from "node:assert/strict";
import { simServer, simulate } from "../scripts/sim-call.ts";
import { watchLive } from "./helpers/harness.ts";
import { arrange, isTape } from "../src/game/tape.ts";

test("callers who play differently get different tapes, and the next call finds them on the shelf", async () => {
  const sim = await simServer();
  const again = { from: "+15550009999" }; let live: Awaited<ReturnType<typeof watchLive>> | undefined;
  const shelves = () => Object.values<any>(sim.server.state().callers).map((c) => c.tapes as string[]).filter((t) => t.length);
  /** The shelves, once `n` tapes are saved. A call is saved just after it ends. */
  const saved = async (n: number) => { for (const end = Date.now() + 5000; shelves().flat().length < n && Date.now() < end; ) await new Promise((r) => setTimeout(r, 10)); return shelves(); };
  try {
    live = await watchLive(sim.port);
    await Promise.all([simulate("chatty", sim.port, again), simulate("silent", sim.port)]);
    const [a, b] = (await saved(2)).flat();
    assert.ok(isTape(a) && isTape(b), `${a} ${b}`);
    assert.notDeepEqual(arrange(a), arrange(b));
    assert.deepEqual((await live.wait("tape", 2)).map((e) => e.tape).sort(), [a, b].sort());
    assert.deepEqual((await live.wait("room", 2)).map((e) => e.tapes), [0, 0]);

    await simulate("chatty", sim.port, again);
    assert.equal((await live.wait("room", 3)).at(-1).tapes, 1);
    assert.deepEqual((await saved(3)).map((t) => t.length).sort(), [1, 2]);
  } finally { live?.close(); await sim.stop(); }
});
