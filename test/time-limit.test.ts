import { test } from "node:test";
import assert from "node:assert/strict";
import { spoken } from "../src/content.ts";
import { dial, fakeClaude, startServer } from "./helpers/harness.ts";

test("the time limit says goodbye before ending the call", async (t) => {
  const claude = await fakeClaude();
  const server = await startServer({ ANTHROPIC_BASE_URL: claude.url, MAX_CALL_SECONDS: "1" });
  t.after(async () => { await server.stop(); claude.close(); });
  const call = await dial(server.port);
  await call.until("the goodbye", (m) => m.token === spoken("time_up"));
  await call.reply(); call.heard();
  await call.until("the end message", (m) => m.type === "end", 12000);
  await call.hangUp();
});
