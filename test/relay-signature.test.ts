import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { dial, fakeClaude, sign, startServer, HOST, type Fake, type Running } from "./helpers/harness.ts";

let claude: Fake, server: Running;
before(async () => { claude = await fakeClaude(); server = await startServer({ ANTHROPIC_BASE_URL: claude.url }); });
after(async () => { await server.stop(); claude.close(); });

test("/relay rejects a connection with no signature", async () => {
  await assert.rejects(dial(server.port, {}, null), /403/);
});

test("/relay rejects a wrong signature", async () => {
  await assert.rejects(dial(server.port, {}, sign("wss://someone-else.example/relay")), /403/);
});

test("/relay accepts Twilio's signature over the wss or https address", async () => {
  for (const scheme of ["wss", "https"]) {
    const call = await dial(server.port, {}, sign(`${scheme}://${HOST}/relay`));
    await call.reply();
    await call.hangUp();
  }
});
