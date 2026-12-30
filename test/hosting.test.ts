// What a host relies on: a truthful health check, a clean stop, and refusing silly requests.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WebSocket, WebSocketServer } from "ws";
import { callsInProgress, handleCall, handOverCalls } from "../src/call/session.ts";
import { createStop } from "../src/stop.ts";
import { Store } from "../src/store/store.ts";
import { startServer } from "./helpers/harness.ts";

test("stopping waits for calls to finish, but not forever", async () => {
  const run = async (calls: number[]) => {
    const log: string[] = []; let n = 0;
    const s = createStop({ inProgress: () => calls[Math.min(n, calls.length - 1)], handOver: () => log.push("hand over"), seconds: 1, exit: () => log.push("exit"), wait: async () => { n++; } });
    const going = s.stop(); s.stop();
    assert.equal(s.stopping(), true);
    await going;
    return { log, n };
  };
  assert.deepEqual(await run([0]), { log: ["exit"], n: 0 });
  assert.deepEqual(await run([1, 1, 0]), { log: ["exit"], n: 2 });
  assert.deepEqual(await run([1]), { log: ["hand over", "exit"], n: 5 });
});

test("a call that is cut by a restart is saved once, and Twilio is told to reconnect", async () => {
  const store = new Store(null), http = createServer(), wss = new WebSocketServer({ server: http });
  wss.on("connection", (ws) => handleCall(ws, store));
  await new Promise<void>((r) => http.listen(0, "127.0.0.1", r));
  const ws = new WebSocket(`ws://127.0.0.1:${(http.address() as AddressInfo).port}`);
  try {
    await new Promise((r) => ws.on("open", r));
    const first = new Promise((r) => ws.once("message", r));
    ws.send(JSON.stringify({ type: "setup", sessionId: "VX-restart", from: "+15550001", connectionType: "initial" }));
    await first;
    assert.equal(callsInProgress(), 1);
    let saves = 0; const save = store.saveProgress.bind(store);
    store.saveProgress = (...a) => { saves++; save(...a); };
    const closed = new Promise<number>((r) => ws.on("close", r));
    handOverCalls();
    assert.equal(await closed, 1012); // Twilio reconnects after 1012. After 1000 it would end the call.
    await new Promise((r) => setTimeout(r, 50));
    assert.deepEqual([saves, callsInProgress()], [1, 0]);
  } finally { handOverCalls(); ws.terminate(); wss.close(); http.close(); }
});

test("the health check is about whether calls would work, not just whether we are awake", async () => {
  const dir = mkdtempSync(join(tmpdir(), "one-line-health-")), file = join(dir, "state.json");
  const good = await startServer({ DATA_FILE: file });
  try {
    const res = await fetch(`http://127.0.0.1:${good.port}/health`);
    assert.deepEqual([res.status, await res.json()], [200, { ok: true, calls: 0, problems: [] }]);
  } finally { await good.stop(); }
  // The data folder's place is taken by a file, so nothing can be saved in it.
  const bad = await startServer({ DATA_FILE: join(file, "state.json") });
  try {
    const res = await fetch(`http://127.0.0.1:${bad.port}/health`);
    assert.deepEqual([res.status, await res.json()], [503, { ok: false, calls: 0, problems: ["saved data can't be written"] }]);
  } finally { await bad.stop().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
});

test("a huge form is refused before it fills the memory", async () => {
  const server = await startServer();
  try {
    const status = await fetch(`http://127.0.0.1:${server.port}/twiml`, { method: "POST", body: "a".repeat(2_000_000) }).then((r) => r.status, () => "closed");
    assert.ok(status === 413 || status === "closed", String(status));
    assert.equal((await fetch(`http://127.0.0.1:${server.port}/health`)).status, 200);
  } finally { await server.stop(); }
});
