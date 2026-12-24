import { WebSocket } from "ws";
import { config } from "../config.ts";
import type { Store } from "../store/store.ts";
import { addMinutes, countCall } from "../store/limits.ts";
import { buildPrompt } from "../character/prompt.ts";
import { respond, type Msg } from "../character/llm.ts";
import { recordTtft } from "../metrics.ts";
import { textMessage, endMessage } from "./relay-messages.ts";
import { silenceWatch } from "./silence.ts";

/** Twilio's three reconnect attempts take about 11 seconds. After this we treat the call as over. */
const RECONNECT_GRACE_MS = 15_000;

/** Calls in progress by Twilio sessionId, so a reconnect finds its call. In memory only. */
const calls = new Map<string, Call>();

type Setup = { sessionId?: string; from?: string; connectionType?: "initial" | "reconnect" };
type Call = ReturnType<typeof startCall>;

/** Handle one ConversationRelay WebSocket. A call may use several if the connection drops. */
export function handleCall(ws: WebSocket, store: Store) {
  let call: Call | undefined;
  ws.on("message", (raw) => {
    const m = JSON.parse(String(raw));
    if (m.type !== "setup") { call?.receive(m); return; }
    const known = m.connectionType === "reconnect" ? calls.get(m.sessionId) : undefined;
    if (known) { call = known; known.resume(ws); }
    else call = startCall(ws, store, m);
  });
  ws.on("close", (code) => call?.disconnected(ws, code));
}

function startCall(socket: WebSocket, store: Store, setup: Setup) {
  let ws = socket;
  const history: Msg[] = [];             // what was said, kept only until the call ends
  let speaking: Msg | null = null;       // the reply being written or heard, which an interruption cuts short
  let writing: AbortController | null = null;
  let waiting: string[] = [];            // messages held while the connection is down
  let spoken = 0;
  let ended = false;
  let grace: NodeJS.Timeout | undefined;
  const startedAt = Date.now();

  const send = (message: string) => { if (ws.readyState === WebSocket.OPEN) ws.send(message); else waiting.push(message); };
  const say = (token: string, last = false) => { spoken += token.length; send(textMessage(token, last)); };
  const speechWait = () => Math.min(6000, 400 + spoken * 60); // heuristic; tokens-played could replace it

  const startReply = () => {
    const reply: Msg = { role: "assistant", content: "" };
    history.push(reply);
    speaking = reply;
    return reply;
  };
  /** Speak a fixed line and remember it like any other reply. */
  const sayLine = (line: string) => { startReply().content = line; say(line, true); };

  const silence = silenceWatch({ waitMs: () => speechWait() + config.silenceSeconds * 1000, say: sayLine });

  async function turn(userText: string) {
    writing?.abort();
    const mine = (writing = new AbortController());
    history.push({ role: "user", content: userText });
    const asked = [...history];
    const reply = startReply();
    spoken = 0;
    silence.stop();
    const t0 = Date.now();
    try {
      await respond({ system, history: asked, signal: mine.signal, onText: (t) => {
        if (mine.signal.aborted) return;
        if (!reply.content) recordTtft(Date.now() - t0);
        reply.content += t;
        say(t);
      } });
      if (mine.signal.aborted) return;
      say("", true);
    } catch (e: any) {
      if (mine.signal.aborted) return;
      console.error("llm error", e?.status ?? e?.name); // never the message: it could quote the caller
      sayLine("Sorry, I lost that. Say it again?");
    }
    writing = null;
    if (ws.readyState === WebSocket.OPEN) silence.arm();
  }

  /** Keep memory honest: he only said what the caller heard. Touches the current reply, never an earlier one. */
  function interrupted(heard: string | undefined) {
    writing?.abort();
    writing = null;
    if (speaking && heard !== undefined) speaking.content = heard.trim();
    speaking = null;
  }

  function finish(at = Date.now()) {
    clearTimeout(limit); clearTimeout(grace); silence.stop();
    writing?.abort();
    if (setup.sessionId) calls.delete(setup.sessionId);
    addMinutes(store, (at - startedAt) / 1000);
  }

  const call = {
    receive(m: any) {
      if (ended) return;
      if (m.type === "prompt" && m.last !== false) { silence.reset(); void turn(m.voicePrompt); }
      else if (m.type === "interrupt") { interrupted(m.utteranceUntilInterrupt); silence.arm(); }
      else if (m.type === "error") console.error("relay error", m.description);
    },
    /** Twilio reconnected after a drop: carry on with the same call. */
    resume(next: WebSocket) {
      clearTimeout(grace);
      ws = next;
      waiting.splice(0).forEach((m) => ws.send(m));
      if (!writing && !ended) silence.arm();
    },
    disconnected(from: WebSocket, code: number) {
      if (from !== ws) return; // an old socket closing after we already resumed on a new one
      silence.stop();
      if (code === 1000 || ended) return finish();
      const droppedAt = Date.now();
      grace = setTimeout(() => finish(droppedAt), RECONNECT_GRACE_MS);
    },
  };

  const caller = store.caller(setup.from ?? "unknown");
  // A reconnect we don't recognise means our server restarted mid-call. It is still not a new call.
  const reconnect = setup.connectionType === "reconnect";
  if (!reconnect) countCall(store, caller);
  const system = buildPrompt(caller.callCount);
  if (setup.sessionId) calls.set(setup.sessionId, call);
  const limit = setTimeout(() => {
    writing?.abort(); silence.stop();
    ended = true;
    sayLine("We're out of time for this call. Thank you for ringing.");
    setTimeout(() => send(endMessage()), speechWait());
  }, config.maxCallSeconds * 1000);
  void turn(reconnect ? "*the line drops, then comes back*" : "*the line clicks open*");
  return call;
}
