import { createServer } from "node:http";
import { WebSocketServer, type WebSocket } from "ws";
import { config } from "./config.ts";
import { Store, type Caller } from "./state.ts";
import { admit, recordCall, CLOSED_LINE } from "./guardrails.ts";
import { buildSystem } from "./persona.ts";
import { respond, type Msg } from "./llm.ts";
import { summarize } from "./summary.ts";
import { sendTelegram } from "./sms.ts";
import type { SessionCtx } from "./tools.ts";
import { relayTwiml, sayAndHangup, validSignature } from "./twilio.ts";

const store = new Store();
const token = process.env.TWILIO_AUTH_TOKEN;

const readForm = (req: import("node:http").IncomingMessage) =>
  new Promise<Record<string, string>>((res) => {
    let b = ""; req.on("data", (d) => (b += d));
    req.on("end", () => res(Object.fromEntries(new URLSearchParams(b))));
  });

const http = createServer(async (req, res) => {
  if (req.url === "/health") { res.end("ok"); return; }
  if (req.url === "/twiml" && req.method === "POST") {
    const params = await readForm(req);
    const url = `https://${config.publicHost}/twiml`;
    if (!validSignature(token, url, params, req.headers["x-twilio-signature"] as string | undefined)) {
      res.statusCode = 403; res.end("bad signature"); return;
    }
    const verdict = admit(store, store.caller(params.From ?? "unknown").id);
    res.setHeader("content-type", "text/xml");
    res.end(verdict.ok ? relayTwiml() : sayAndHangup(CLOSED_LINE));
    return;
  }
  res.statusCode = 404; res.end();
});

const wss = new WebSocketServer({ server: http, path: "/relay" });

wss.on("connection", (ws: WebSocket) => {
  let caller: Caller | null = null;
  let history: Msg[] = [];
  let system = "";
  let abort = new AbortController();
  let startedAt = Date.now();
  let timer: NodeJS.Timeout | undefined;
  let phone: string | null = null; // raw number lives only in memory for this call, for the SMS
  const ctx: SessionCtx = {};

  const say = (token: string, last = false) => ws.send(JSON.stringify({ type: "text", token, last }));

  async function turn(userText: string) {
    if (!caller) return;
    abort = new AbortController();
    history.push({ role: "user", content: userText });
    try {
      const added = await respond({ system, history, store, caller, ctx, onText: (t) => say(t), signal: abort.signal });
      say("", true);
      history.push(...added);
    } catch (e: any) {
      if (abort.signal.aborted) return;
      console.error("llm error", e?.message);
      say("The line's gone to static. Say that again?", true);
    }
  }

  ws.on("message", async (raw) => {
    const m = JSON.parse(String(raw));
    switch (m.type) {
      case "setup": {
        phone = m.from ?? null;
        caller = store.caller(m.from ?? "unknown");
        const returning = caller.callCount > 0;
        store.startCall(caller);
        const heard = store.rumoursFor(caller);
        heard.forEach((r) => store.markHeard(caller!, r));
        system = buildSystem(caller, heard, { returning });
        startedAt = Date.now();
        timer = setTimeout(() => {
          say("That's my hour, caller. Ring again.", true);
          ws.send(JSON.stringify({ type: "end" }));
        }, config.maxCallSeconds * 1000);
        await turn("*the line clicks open*");
        break;
      }
      case "prompt":
        if (m.last !== false) { abort.abort(); await turn(m.voicePrompt); }
        break;
      case "interrupt": {
        abort.abort();
        // Keep memory honest: Dot only "said" what the caller actually heard.
        const last = [...history].reverse().find((h) => h.role === "assistant");
        if (last && m.utteranceUntilInterrupt) last.content = m.utteranceUntilInterrupt;
        break;
      }
      case "error": console.error("relay error", m.description); break;
    }
  });

  ws.on("close", async () => {
    clearTimeout(timer);
    if (!caller) return;
    recordCall(store, caller.id, (Date.now() - startedAt) / 1000);
    caller.summary = await summarize(history, caller.summary, caller.callCount);
    store.save();
    if (ctx.telegram && phone) await sendTelegram(phone, ctx.telegram);
  });
});

http.listen(config.port, () => console.log(`Midnight Exchange listening on :${config.port}`));
