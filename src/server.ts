import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { WebSocketServer } from "ws";
import { config } from "./config.ts";
import { Store } from "./store/store.ts";
import { admit, CLOSED_LINE } from "./store/limits.ts";
import { relayTwiml, sayAndHangup, hangup } from "./call/twiml.ts";
import { validSignature } from "./call/signature.ts";
import { handleCall } from "./call/session.ts";
import { ttftSummary } from "./metrics.ts";
import { isPersona } from "./legacy/residents.ts";
import { seedDemo } from "./legacy/demo.ts";
import { boardHtml } from "./legacy/board.ts";

const store = new Store();
const token = process.env.TWILIO_AUTH_TOKEN;
const BOARD_PHONE = process.env.PUBLIC_PHONE ?? "(set PUBLIC_PHONE)";

const readForm = (req: IncomingMessage) =>
  new Promise<Record<string, string>>((res) => {
    let b = ""; req.on("data", (d) => (b += d));
    req.on("end", () => res(Object.fromEntries(new URLSearchParams(b))));
  });

const signed = (req: IncomingMessage, params: Record<string, string>) =>
  validSignature(token, `https://${config.publicHost}${req.url}`, params, req.headers["x-twilio-signature"] as string | undefined);

const xml = (res: ServerResponse, body: string) => { res.setHeader("content-type", "text/xml"); res.end(body); };

const http = createServer(async (req, res) => {
  const path = (req.url ?? "").split("?")[0];
  if (path === "/health") { res.end("ok"); return; }
  if (path === "/metrics") { res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ ttft_ms: ttftSummary() })); return; }
  if (path === "/") { res.setHeader("content-type", "text/html"); res.end(boardHtml(store, BOARD_PHONE)); return; }

  if (path === "/twiml" && req.method === "POST") {
    const params = await readForm(req);
    if (!signed(req, params)) { res.statusCode = 403; res.end("bad signature"); return; }
    const caller = store.caller(params.From ?? "unknown");
    if (new URL(req.url!, "http://x").searchParams.get("demo") === "1") seedDemo(store, caller);
    const verdict = admit(store, caller.id);
    xml(res, verdict.ok ? relayTwiml("dot", 0, 0) : sayAndHangup(CLOSED_LINE));
    return;
  }

  // Twilio requests this when a ConversationRelay session ends (our `end` message carries HandoffData).
  if (path === "/handoff" && req.method === "POST") {
    const params = await readForm(req);
    if (!signed(req, params)) { res.statusCode = 403; res.end("bad signature"); return; }
    let h: any = {};
    try { h = JSON.parse(params.HandoffData ?? "{}"); } catch { /* no handoff: hang up */ }
    if (!isPersona(h.persona)) { xml(res, hangup()); return; }
    xml(res, relayTwiml(h.persona, Number(h.elapsed) || 0, (Number(h.seg) || 0) + 1));
    return;
  }
  res.statusCode = 404; res.end();
});

new WebSocketServer({ server: http, path: "/relay" }).on("connection", (ws) => handleCall(ws, store));

http.listen(config.port, () => console.log(`Midnight Exchange listening on :${config.port}`));
