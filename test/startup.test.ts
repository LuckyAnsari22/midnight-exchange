import { test } from "node:test";
import assert from "node:assert/strict";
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

test("production refuses to start with a missing or example CALLER_HASH_SALT", async () => {
  for (const salt of ["", "change-me", "dev-salt"]) {
    const r = await start({ CALLER_HASH_SALT: salt });
    assert.equal(r.started, false, `salt "${salt}"`);
    assert.equal(r.exitCode, 1);
    assert.match(r.output, /CALLER_HASH_SALT/);
  }
});

test("production starts when both are set", async () => {
  assert.equal((await start({})).started, true);
});
