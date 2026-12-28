import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { validSignature } from "../src/call/signature.ts";
import { relayTwiml } from "../src/call/twiml.ts";

test("accepts a correct Twilio signature and rejects a wrong one", () => {
  const url = "https://x.example/twiml", params = { From: "+1555", CallSid: "CA1" };
  const sig = createHmac("sha1", "tok").update(url + "CallSidCA1From+1555").digest("base64");
  assert.equal(validSignature("tok", url, params, sig), true);
  assert.equal(validSignature("tok", url, params, "nope"), false);
  assert.equal(validSignature("tok", url, params, undefined), false);
});

test("TwiML turns off the profanity filter and enables reconnect", () => {
  const x = relayTwiml();
  assert.match(x, /profanityFilter="false"/);
  assert.match(x, /applicationReconnect="true"/);
  assert.match(x, /interruptible="any"/);                       // a key press stops her too
  assert.match(x, /reportInputDuringAgentSpeech="any"/);        // or distress during the song would never reach us
  assert.match(x, /partialPrompts="true"/);
  assert.match(x, /ignoreBackchannel="false"/);                 // "okay" must stop the noise
  assert.match(x, /events="speaker-events tokens-played"/);
});
