// Whole calls on the real server: what ends up on the shelf, and what the screen is told.
import { test } from "node:test";
import assert from "node:assert/strict";
import { get } from "node:http";
import { simServer, simulate } from "../scripts/sim-call.ts";
import { arrange, isTape } from "../src/game/tape.ts";

test("callers who play differently get different tapes, and the next call finds them on the shelf", async () => {
  const sim = await simServer();
  const events: any[] = [], again = { from: "+15550009999" };
  const live = get(`http://127.0.0.1:${sim.port}/live`, (res) => { res.setEncoding("utf8"); let buffer = "";
    res.on("data", (d) => { buffer += d; const whole = buffer.split("\n\n"); buffer = whole.pop()!; for (const e of whole) if (e.startsWith("data: ")) events.push(JSON.parse(e.slice(6))); });
    res.on("error", () => {}); });
  live.on("error", () => {});
  const shelves = () => Object.values<any>(sim.server.state().callers).map((c) => c.tapes as string[]).filter((t) => t.length);
  const settle = () => new Promise((r) => setTimeout(r, 300));
  try {
    await settle();
    await Promise.all([simulate("chatty", sim.port, again), simulate("silent", sim.port)]);
    await settle();
    const [a, b] = shelves().flat();
    assert.ok(isTape(a) && isTape(b), `${a} ${b}`);
    assert.notDeepEqual(arrange(a), arrange(b));
    assert.deepEqual(events.filter((e) => e.type === "tape").map((e) => e.tape).sort(), [a, b].sort());
    assert.deepEqual(events.filter((e) => e.type === "room").map((e) => e.tapes), [0, 0]);

    await simulate("chatty", sim.port, again);
    await settle();
    assert.equal(events.filter((e) => e.type === "room").at(-1).tapes, 1);
    assert.deepEqual(shelves().map((t) => t.length).sort(), [1, 2]);
  } finally { live.destroy(); await sim.stop(); }
});
