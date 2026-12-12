import { createServer, type IncomingMessage } from "node:http";
import { WebSocketServer, type WebSocket } from "ws";
import { config } from "./config.ts";
import { Store, type Caller } from "./state.ts";
import { admit, recordCall, CLOSED_LINE } from "./guardrails.ts";
import { buildSystem, buildResident } from "./persona.ts";
import { respond, type Msg } from "./llm.ts";
import { summarize } from "./summary.ts";
import { sendTelegram } from "./sms.ts";
import type { SessionCtx } from "./tools.ts";
import { isPersona, type PersonaId } from "./residents.ts";
import { relayTwiml, sayAndHangup, validSignature } from "./twilio.ts";
import { seedDemo } from "./demo.ts";
import { boardHtml } from "./board.ts";
import { recordTtft, ttftSummary } from "./metrics.ts";
import { RESIDENTS } from "./residents.ts";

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

const xml = (res: import("node:http").ServerResponse, body: string) => { res.setHeader("content-type", "text/xml"); res.end(body); };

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
    if (!isPersona(h.persona)) { xml(res, `<?xml version="1.0" encoding="UTF-8"?><Response><Hangup/></Response>`); return; }
    xml(res, relayTwiml(h.persona, Number(h.elapsed) || 0, (Number(h.seg) || 0) + 1));
    return;
  }
  res.statusCode = 404; res.end();
});

const wss = new WebSocketServer({ server: http, path: "/relay" });

wss.on("connection", (ws: WebSocket) => {
  let caller: Caller | null = null;
  let persona: PersonaId = "dot";
  let seg = 0;
  let history: Msg[] = [];
  let system = "";
  let abort = new AbortController();
  let startedAt = Date.now();
  let elapsedBefore = 0;
  let timer: NodeJS.Timeout | undefined;
  let phone: string | null = null; // raw number lives only in memory for this call, for the SMS
  let spoken = 0;
  let silenceTimer: NodeJS.Timeout | undefined;
  let nudges = 0;
  let configWaiter: (() => void) | null = null;
  const ctx: SessionCtx = {};

  const say = (token: string, last = false) => { spoken += token.length; ws.send(JSON.stringify({ type: "text", token, last })); };
  const elapsed = () => elapsedBefore + (Date.now() - startedAt) / 1000;

  const speechWait = () => Math.min(6000, 400 + spoken * 60); // heuristic; tokens-played could replace it

  const NUDGE: Record<PersonaId, [string, string]> = {
    dot: ["Still there, caller? The line's gone quiet.", "Static's all I'm getting. Ring me again."],
    abel: ["Are you still with me, child?", "I'll leave you to your thoughts. Goodnight."],
    harlan: ["Well? Cat got your tongue?", "Ah, to hell with it. I'm hanging up."],
    mina: ["Hello? Did you fall in the river?", "Fine. I'm going. Bye."],
  };
  const armSilence = () => {
    clearTimeout(silenceTimer);
    silenceTimer = setTimeout(() => {
      const line = NUDGE[persona][Math.min(nudges, 1)];
      say(line, true);
      if (nudges++ >= 1) endSession(); else armSilence();
    }, speechWait() + config.silenceSeconds * 1000);
  };

  /** In-session patch-through: change the TTS voice with a `config` message, keep the call and timer. */
  const switchVoice = (to: PersonaId) => {
    setTimeout(async () => {
      const r = RESIDENTS[to];
      ws.send(JSON.stringify({ type: "config", language: { code: "en-US", ttsProvider: r.tts.provider, ...(r.tts.voice ? { voice: r.tts.voice } : {}) } }));
      await new Promise<void>((res) => { configWaiter = res; setTimeout(res, 1500); }); // configUpdated, or give up waiting
      configWaiter = null;
      persona = to; seg += 1; ctx.handoff = undefined; history = [];
      system = to === "dot" ? buildSystem(caller!, store.rumoursFor(caller!), { returning: true }) : buildResident(to, caller!);
      await turn("*a plug clicks into the board*");
    }, speechWait());
  };

  /** Give queued speech time to play (unverified heuristic), then end the relay session. */
  const endSession = (handoff?: PersonaId) => {
    const wait = speechWait();
    setTimeout(() => {
      const data = handoff ? { handoffData: JSON.stringify({ persona: handoff, elapsed: elapsed(), seg }) } : {};
      ws.send(JSON.stringify({ type: "end", ...data }));
    }, wait);
  };

  async function turn(userText: string) {
    if (!caller) return;
    abort = new AbortController();
    history.push({ role: "user", content: userText });
    spoken = 0;
    clearTimeout(silenceTimer);
    const t0 = Date.now();
    let first = true;
    try {
      const added = await respond({ system, history, store, caller, ctx, persona, signal: abort.signal,
        onText: (t) => { if (first) { first = false; recordTtft(Date.now() - t0); } say(t); } });
      say("", true);
      history.push(...added);
      if (ctx.ended) endSession();                 // case closed: hang up after the ending speech
      else if (ctx.handoff) config.patchMode === "handoff" ? endSession(ctx.handoff) : switchVoice(ctx.handoff);
      else armSilence();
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
        const p = m.customParameters ?? {};
        persona = isPersona(p.persona) ? p.persona : "dot";
        seg = Number(p.seg) || 0;
        elapsedBefore = Number(p.elapsed) || 0;
        caller = store.caller(m.from ?? "unknown");
        const returning = caller.callCount > 0;
        if (seg === 0) store.startCall(caller);
        const heard = persona === "dot" ? store.rumoursFor(caller) : [];
        heard.forEach((r) => store.markHeard(caller!, r));
        system = persona === "dot" ? buildSystem(caller, heard, { returning }) : buildResident(persona, caller);
        startedAt = Date.now();
        const left = Math.max(5, config.maxCallSeconds - elapsedBefore);
        timer = setTimeout(() => { say("That's my hour, caller. Ring again.", true); endSession(); }, left * 1000);
        await turn(seg === 0 ? "*the line clicks open*" : "*a plug clicks into the board*");
        break;
      }
      case "prompt":
        if (m.last !== false && !ctx.handoff && !ctx.ended) { nudges = 0; abort.abort(); await turn(m.voicePrompt); }
        break;
      case "interrupt": {
        abort.abort();
        // Keep memory honest: they only "said" what the caller actually heard.
        const last = [...history].reverse().find((h) => h.role === "assistant");
        if (last && m.utteranceUntilInterrupt) last.content = m.utteranceUntilInterrupt;
        break;
      }
      case "info": if (m.name === "configUpdated") configWaiter?.(); break;
      case "error": console.error("relay error", m.description); break;
    }
  });

  ws.on("close", async () => {
    clearTimeout(timer); clearTimeout(silenceTimer);
    if (!caller) return;
    recordCall(store, caller.id, (Date.now() - startedAt) / 1000, seg === 0);
    if (!ctx.handoff) caller.summary = await summarize(history, caller.summary, caller.callCount);
    store.save();
    if (ctx.telegram && phone) await sendTelegram(phone, ctx.telegram);
  });
});

http.listen(config.port, () => console.log(`Midnight Exchange listening on :${config.port}`));
