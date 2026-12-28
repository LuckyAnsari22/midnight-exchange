// What Twilio is told to do once ConversationRelay is finished, whether it went well or not.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { HOST, sign, startServer, type Running } from "./helpers/harness.ts";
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
  assert.match(server.output(), /64101/);
  assert.doesNotMatch(server.output() + xml, /private detail/);
});

test("a call that ended normally just ends", async () => {
  for (const SessionStatus of ["ended", "completed"]) assert.doesNotMatch(await (await post({ SessionStatus })).text(), /<Say>/, SessionStatus);
});

test("strangers can't report endings", async () => {
  assert.equal((await post({ SessionStatus: "failed" }, "nope")).status, 403);
});
