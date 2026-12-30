// What Twilio is told to do once ConversationRelay is finished, whether it went well or not.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { dial, HOST, sign, startServer, type Running } from "./helpers/harness.ts";
import { relayTwiml } from "../src/call/twiml.ts";

let server: Running;
before(async () => { server = await startServer(); });
after(() => server.stop());
const post = (params: Record<string, string>, signature = sign(`https://${HOST}/ended`, params)) =>
  fetch(`http://127.0.0.1:${server.port}/ended`, { method: "POST", headers: { "x-twilio-signature": signature }, body: new URLSearchParams(params) });

test("Twilio is told where to report how the call ended", () => {
  assert.match(relayTwiml(), /<Connect action="https:\/\/[^"]+\/ended" method="POST">/);
});

test("if the connection fails, the caller hears why instead of silence", async () => {
  const xml = await (await post({ CallStatus: "in-progress", SessionStatus: "failed", ErrorCode: "64101", ErrorMessage: "a private detail" })).text();
  assert.match(xml, /<Say>[^<]*our side[^<]*<\/Say><Hangup\/>/);
  for (const end = Date.now() + 3000; !/64101/.test(server.output()) && Date.now() < end; ) await new Promise((r) => setTimeout(r, 10)); // the log arrives from another process
  assert.match(server.output(), /64101/);
  assert.doesNotMatch(server.output() + xml, /private detail/);
});

test("a call that ended normally just ends", async () => {
  for (const SessionStatus of ["ended", "completed"]) {
    const xml = await (await post({ SessionStatus })).text();
    assert.match(xml, /<Hangup\/>/, SessionStatus); assert.doesNotMatch(xml, /<Say>/, SessionStatus);
  }
});

test("strangers can't report endings", async () => {
  assert.equal((await post({ SessionStatus: "failed" }, "nope")).status, 403);
});

test("when too many people are on the line, the next caller hears that it is busy", async () => {
  const small = await startServer({ MAX_CALLS_AT_ONCE: "1" });
  try {
    const params = { From: "+15550123" };
    const ring = async () => (await fetch(`http://127.0.0.1:${small.port}/twiml`, { method: "POST", headers: { "x-twilio-signature": sign(`https://${HOST}/twiml`, params) }, body: new URLSearchParams(params) })).text();
    assert.match(await ring(), /<ConversationRelay/);
    const call = await dial(small.port, { sessionId: "VX-busy" });
    await call.until("her first line", (m) => m.type === "text");
    assert.match(await ring(), /busy/);
    await call.hangUp();
    assert.match(await ring(), /<ConversationRelay/);
  } finally { await small.stop(); }
});

test("people ringing in the same moment can't all get past the limit", async () => {
  const small = await startServer({ MAX_CALLS_AT_ONCE: "2" });
  try {
    const send = async (path: string, params: Record<string, string>) => (await fetch(`http://127.0.0.1:${small.port}${path}`, { method: "POST", headers: { "x-twilio-signature": sign(`https://${HOST}${path}`, params) }, body: new URLSearchParams(params) })).text();
    const ring = (n: number) => send("/twiml", { From: `+1555000${n}`, CallSid: `CA-${n}` });
    const answers = await Promise.all([1, 2, 3, 4].map(ring));
    const inside = [1, 2, 3, 4].filter((_, i) => /<ConversationRelay/.test(answers[i]));
    assert.equal(inside.length, 2);
    assert.match(await ring(inside[0]), /<ConversationRelay/, "Twilio asking twice about one call isn't a second call");
    await send("/ended", { CallSid: `CA-${inside[0]}`, SessionStatus: "failed", ErrorCode: "64101" });
    assert.match(await ring(9), /<ConversationRelay/, "a call that never connected gives its place back");
    assert.match(await ring(10), /busy/);
    const call = await dial(small.port, { sessionId: "VX-placed", callSid: "CA-9" });
    await call.until("her first line", (m) => m.type === "text");
    assert.match(await ring(9), /<ConversationRelay/, "nor is asking again once that call has connected");
    await call.hangUp();
    assert.match(await ring(10), /<ConversationRelay/, "a held place and its call are counted once, and freed once");
  } finally { await small.stop(); }
});
