import { test } from "node:test";
import assert from "node:assert/strict";
import { num, productionProblems } from "../src/config.ts";
import { LINES, SAFETY_LINES } from "../src/content.ts";
import { startServer } from "./helpers/harness.ts";

const start = async (env: Record<string, string>) => {
  const s = await startServer({ NODE_ENV: "production", ...env });
  const result = { started: s.started, exitCode: s.exitCode(), output: s.output() };
  await s.stop();
  return result;
};

test("production refuses to start without TWILIO_AUTH_TOKEN", async () => {
  const r = await start({ TWILIO_AUTH_TOKEN: "" });
  assert.equal(r.started, false);
  assert.equal(r.exitCode, 1);
  assert.match(r.output, /TWILIO_AUTH_TOKEN/);
});

test("a mistyped limit keeps the default instead of closing the line or removing the limit", () => {
  for (const bad of [undefined, "", " ", "five", "Infinity", "-1", "0", "NaN"]) assert.equal(num(bad, 5, 1), 5, String(bad));
  assert.deepEqual([num("3", 5, 1), num("0", 8)], [3, 0]);
});

test("production refuses an address Twilio couldn't reach", () => {
  const said = (PUBLIC_HOST: string) => /PUBLIC_HOST/.test(productionProblems({ NODE_ENV: "production", PUBLIC_HOST }, [], []).join());
  for (const bad of ["https://calls.example.com", "calls.example.com/twiml", "localhost:8080", "127.0.0.1", "calls example.com"]) assert.ok(said(bad), bad);
  for (const good of ["my-app.fly.dev", "calls.example.com", "a1b2.ngrok-free.app:443"]) assert.ok(!said(good), good);
});

test("production refuses to start with a missing or example CALLER_HASH_SALT", async () => {
  for (const salt of ["", "change-me", "dev-salt"]) {
    const r = await start({ CALLER_HASH_SALT: salt });
    assert.equal(r.started, false, `salt "${salt}"`);
    assert.equal(r.exitCode, 1);
    assert.match(r.output, /CALLER_HASH_SALT/);
  }
});

test("production refuses to start until docs/SAFETY.md has the verified words", async () => {
  const good = { NODE_ENV: "production", TWILIO_AUTH_TOKEN: "t", CALLER_HASH_SALT: "s", ANTHROPIC_API_KEY: "k", PUBLIC_HOST: "calls.example" };
  assert.deepEqual(productionProblems(good, [], []), []);
  assert.match(productionProblems(good, ["support"], []).join(), /SAFETY\.md.*support/);
  for (const key of ["ANTHROPIC_API_KEY", "PUBLIC_HOST"]) assert.match(productionProblems({ ...good, [key]: "" }, [], []).join(), new RegExp(key));
  assert.match(productionProblems({ ...good, TWILIO_API_KEY: "SK" }, [], []).join(), /TWILIO_APP_SID/);
  assert.equal(productionProblems({ ...good, SIM_SPEED: "20" }, [], []).length, 1);
  const gaps = SAFETY_LINES.some((key) => !LINES[key].text);
  assert.equal((await start({})).started, !gaps);
});
