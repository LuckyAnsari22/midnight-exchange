import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { dial, fakeClaude, orphanedToolResults, startServer, textOf, type Fake, type Running } from "./helpers/harness.ts";
import { SMALL_THINGS, spoken, withoutGaps } from "../src/content.ts";

// Claude writes only her reactions ("One two three." here). Every other line is fixed.
let claude: Fake, server: Running;
before(async () => { claude = await fakeClaude(); server = await startServer({ ANTHROPIC_BASE_URL: claude.url }); });
after(async () => { await server.stop(); claude.close(); });

const text = (key: string) => spoken(key);
const smallThing = (m: { token?: string }) => m.token === spoken("reached.small_thing", SMALL_THINGS[0].id);
/** Most of her request, so it counts as heard. */
const most = spoken("reached.small_thing", SMALL_THINGS[0].id).slice(0, 60);
const assistant = () => claude.requests.at(-1)!.filter((m) => m.role === "assistant").map(textOf);
const users = () => claude.requests.at(-1)!.filter((m) => m.role === "user").map(textOf);
const callers = () => Object.values(server.state().callers as Record<string, any>);
const callCount = () => callers().reduce((n, c) => n + c.callCount, 0);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let n = 0;
const fresh = () => ({ sessionId: `VX-${++n}`, from: `+1555100${n}` });

/** Dial and get past the noise. She has asked who is there, and the caller has heard it. */
async function reached(who: object = fresh()) {
  const call = await dial(server.port, who);
  await call.until("her racing thoughts", (m) => m.token === text("noise.racing"));
  call.send({ type: "interrupt", utteranceUntilInterrupt: "Okay so" });
  call.say("hello");
  await call.until("her opening", (m) => m.token === text("reached.opening"));
  await call.reply();
  call.heard();
  return call;
}

test("interrupting a reply that is still being written keeps the earlier ones", async () => {
  const call = await reached();
  call.say("SLOW");
  await call.until("the first word", (m) => m.token === "One");
  call.send({ type: "interrupt", utteranceUntilInterrupt: "On" });
  call.say("sorry, go on");
  // She never got to ask, so she asks now instead of moving on.
  await call.until("the small thing", smallThing);
  await wait(50);
  call.send({ type: "interrupt", utteranceUntilInterrupt: most });
  call.say("sure");
  await call.until("the next beat", (m) => m.token === text("heard.question"));
  // Her first line is left out because Claude's API needs the caller first, and gaps are left out so Claude can't copy them.
  assert.equal(claude.requests.at(-1)![0].role, "user");
  assert.deepEqual(assistant(), [withoutGaps(text("reached.opening")), "On", most.trim()].filter(Boolean));
  await call.hangUp();
});

test("speaking over a reply does not trigger the fallback line", async () => {
  const call = await reached();
  call.say("SLOW");
  await call.until("the first word", (m) => m.token === "One");
  call.send({ type: "interrupt", utteranceUntilInterrupt: "On" });
  call.say("hello");
  await call.reply(); await wait(400);
  assert.ok(!call.got.some((m) => m.token === text("reached.react")));
  await call.hangUp();
});

test("a tool call from Claude leaves no orphaned tool result", async () => {
  const call = await reached();
  call.say("TOOL");
  await call.until("the small thing", smallThing);
  call.send({ type: "interrupt", utteranceUntilInterrupt: `One two three. ${most}` });
  call.say("sure");
  await call.until("the next beat", (m) => m.token === text("heard.question"));
  assert.deepEqual(orphanedToolResults(claude.requests.at(-1)!), []);
  await call.hangUp();
});

test("a reconnect continues the same call and does not count as a new one", async () => {
  const who = fresh(); const before = callCount();
  const call = await reached(who);
  await call.drop();
  const again = await dial(server.port, { ...who, connectionType: "reconnect", reconnectAttempt: 1 });
  again.send({ type: "interrupt" });
  again.say("still here");
  await again.until("the small thing", smallThing);
  assert.equal(callCount() - before, 1);
  assert.deepEqual(users().slice(0, 2), ["hello", "still here"]);
  assert.ok(!again.got.some((m) => m.token === text("noise.racing")), "the story does not start again");
  await again.hangUp();
});

test("a reconnect after our server restarted is not counted as a new call", async () => {
  const before = callCount();
  const call = await dial(server.port, { ...fresh(), connectionType: "reconnect", reconnectAttempt: 1 });
  await call.reply();
  await call.hangUp();
  assert.equal(callCount() - before, 0);
});

test("words written while the connection is down are spoken after the reconnect", async () => {
  const who = fresh();
  const call = await reached(who);
  call.say("SLOW");
  await call.until("the first word", (m) => m.token === "One");
  await call.drop();
  await wait(900);
  const again = await dial(server.port, { ...who, connectionType: "reconnect", reconnectAttempt: 1 });
  await again.until("the end of her reaction", (m) => m.token === " three.");
  await again.until("the small thing", smallThing);
  await again.hangUp();
});

test("a phone key counts as reaching her", async () => {
  const call = await dial(server.port, fresh());
  await call.reply();
  call.send({ type: "dtmf", digit: "5" });
  await call.until("her opening", (m) => m.token === text("reached.opening"));
  await call.hangUp();
});

test("if Claude fails she says the fixed line, and nothing the caller said is saved or logged", async () => {
  const call = await reached();
  call.say("my secret is FAIL");
  await call.until("the fixed reaction", (m) => m.token === text("reached.react"));
  await call.until("the small thing", smallThing);
  await call.hangUp();
  assert.doesNotMatch(JSON.stringify(server.state()) + server.output(), /secret/);
  assert.equal(callers().at(-1).smallThing, SMALL_THINGS[0].id);
});

test("the time from a caller's words to her answer is measured", async () => {
  const read = async () => (await fetch(`http://127.0.0.1:${server.port}/metrics`)).json() as Promise<any>;
  const before = (await read()).reply_ms.n;
  const call = await reached();
  const { reply_ms, target_ms } = await read();
  assert.ok(reply_ms.n > before);
  assert.ok(reply_ms.p50 >= 0 && target_ms === 1200);
  await call.hangUp();
});
