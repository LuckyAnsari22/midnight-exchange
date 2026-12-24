import { test } from "node:test";
import assert from "node:assert/strict";
import { sendTelegram, telegramBody, smsConfigured } from "../src/legacy/sms.ts";

const env = { sid: "AC1", token: "t", from: "+1555", enabled: "true" };

test("does nothing unless explicitly enabled", async () => {
  let called = false;
  const ok = await sendTelegram("+1", "hi", { ...env, enabled: "false" }, (async () => { called = true; return new Response(); }) as any);
  assert.equal(ok, false); assert.equal(called, false); assert.equal(smsConfigured({}), false);
});

test("posts a basic-auth form to Twilio and truncates the body", async () => {
  let seen: any;
  const f = (async (url: string, init: any) => { seen = { url, init }; return new Response("{}", { status: 201 }); }) as any;
  assert.equal(await sendTelegram("+1999", "x".repeat(500), env, f), true);
  assert.match(seen.url, /Accounts\/AC1\/Messages\.json/);
  assert.match(seen.init.headers.authorization, /^Basic /);
  assert.ok(telegramBody("x".repeat(500)).length < 200);
});
