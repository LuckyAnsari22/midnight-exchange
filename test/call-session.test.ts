import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { dial, fakeClaude, orphanedToolResults, startServer, textOf, type Fake, type Running } from "./helpers/harness.ts";

let claude: Fake, server: Running;
before(async () => { claude = await fakeClaude(); server = await startServer({ ANTHROPIC_BASE_URL: claude.url }); });
after(async () => { await server.stop(); claude.close(); });

const assistant = () => claude.requests.at(-1)!.filter((m) => m.role === "assistant").map(textOf);
const callCount = () => Object.values(server.state().callers as Record<string, { callCount: number }>).map((c) => c.callCount);
let n = 0;
const fresh = () => ({ sessionId: `VX-${++n}`, from: `+1555100${n}` });

test("interrupting a reply that is still being written keeps the previous reply", async () => {
  const call = await dial(server.port, fresh());
  await call.reply();
  call.say("SLOW");
  await call.until("the first word", (m) => m.token === "One ");
  call.send({ type: "interrupt", utteranceUntilInterrupt: "On" });
  call.say("hello");
  await call.reply();
  assert.deepEqual(assistant(), ["One two three.", "On"]);
  await call.hangUp();
});

test("interrupting a finished reply keeps only what the caller heard", async () => {
  const call = await dial(server.port, fresh());
  await call.reply();
  call.send({ type: "interrupt", utteranceUntilInterrupt: "One" });
  call.say("hello");
  await call.reply();
  assert.deepEqual(assistant(), ["One"]);
  await call.hangUp();
});

test("speaking over a reply does not trigger the error line", async () => {
  const call = await dial(server.port, fresh());
  await call.reply();
  call.say("SLOW");
  await call.until("the first word", (m) => m.token === "One ");
  call.say("hello");
  await call.reply();
  await new Promise((r) => setTimeout(r, 200));
  const tokens = call.got.map((m) => m.token).filter(Boolean);
  assert.deepEqual([...new Set(tokens)], ["One ", "two ", "three."]);
  await call.hangUp();
});

test("an interruption after a tool call leaves no orphaned tool result", async () => {
  const call = await dial(server.port, fresh());
  await call.reply();
  call.say("TOOL");
  await call.reply();
  call.send({ type: "interrupt", utteranceUntilInterrupt: "One" });
  call.say("hello");
  await call.reply();
  assert.deepEqual(orphanedToolResults(claude.requests.at(-1)!), []);
  await call.hangUp();
});

test("a reconnect continues the same call and does not count as a new one", async () => {
  const who = fresh();
  const before = callCount().reduce((a, b) => a + b, 0);
  const call = await dial(server.port, who);
  await call.reply();
  await call.drop();
  const again = await dial(server.port, { ...who, connectionType: "reconnect", reconnectAttempt: 1 });
  again.say("still here");
  await again.reply();
  assert.equal(callCount().reduce((a, b) => a + b, 0) - before, 1);
  const last = claude.requests.at(-1)!;
  assert.deepEqual(last.map(textOf).slice(-2), ["One two three.", "still here"]);
  await again.hangUp();
});

test("a reconnect after our server restarted is not counted as a new call", async () => {
  const who = fresh();
  const before = callCount().reduce((a, b) => a + b, 0);
  const call = await dial(server.port, { ...who, connectionType: "reconnect", reconnectAttempt: 1 });
  await call.reply();
  await call.hangUp();
  assert.equal(callCount().reduce((a, b) => a + b, 0) - before, 0);
});

test("words written while the connection is down are spoken after the reconnect", async () => {
  const who = fresh();
  const call = await dial(server.port, who);
  await call.reply();
  call.say("SLOW");
  await call.until("the first word", (m) => m.token === "One ");
  await call.drop();
  const again = await dial(server.port, { ...who, connectionType: "reconnect", reconnectAttempt: 1 });
  await again.reply();
  assert.equal(again.got.map((m) => m.token).join("").endsWith("three."), true);
  await again.hangUp();
});

test("nothing a caller says is saved or logged, even when Claude fails", async () => {
  const call = await dial(server.port, fresh());
  await call.reply();
  call.say("my secret is FAIL");
  await call.reply();
  await call.hangUp();
  assert.doesNotMatch(JSON.stringify(server.state()) + server.output(), /secret/);
});
