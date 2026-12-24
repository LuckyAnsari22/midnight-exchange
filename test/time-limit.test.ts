import { test } from "node:test";
import assert from "node:assert/strict";
import { dial, fakeClaude, startServer } from "./helpers/harness.ts";

test("the time limit says goodbye before ending the call", async () => {
  const claude = await fakeClaude();
  const server = await startServer({ ANTHROPIC_BASE_URL: claude.url, MAX_CALL_SECONDS: "1" });
  const call = await dial(server.port);
  await call.until("the goodbye", (m) => /out of time/.test(m.token ?? ""));
  await call.until("the end message", (m) => m.type === "end", 8000);
  await call.hangUp(); await server.stop(); claude.close();
});
