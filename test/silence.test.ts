import { test } from "node:test";
import assert from "node:assert/strict";
import { dial, fakeClaude, startServer } from "./helpers/harness.ts";

test("a long silence gets two gentle lines, no blame and no hang-up", async () => {
  const claude = await fakeClaude();
  const server = await startServer({ ANTHROPIC_BASE_URL: claude.url, SILENCE_SECONDS: "0.1" });
  const call = await dial(server.port);
  await call.reply();
  await new Promise((r) => setTimeout(r, 9000));
  const lines = call.got.filter((m) => m.last && m.token).map((m) => m.token);
  assert.deepEqual(lines, ["I'm still here. Take your time.", "No rush. I'm not going anywhere."]);
  assert.ok(!call.got.some((m) => m.type === "end"));
  assert.equal(call.ws.readyState, call.ws.OPEN);
  await call.hangUp(); await server.stop(); claude.close();
});
