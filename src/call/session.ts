import { randomUUID } from "node:crypto";
import { WebSocket } from "ws";
import { config } from "../config.ts";
import type { Store } from "../store/store.ts";
import { addMinutes, countCall } from "../store/limits.ts";
import { buildPrompt } from "../character/prompt.ts";
import { respond } from "../character/llm.ts";
import { recordTtft } from "../metrics.ts";
import { createDirector } from "./director.ts";
import { endMessage, textMessage, voiceMessage } from "./relay-messages.ts";

/** Twilio's three reconnect attempts take about 11 seconds. After this we treat the call as over. */
const RECONNECT_GRACE_MS = 15_000;
const TICK_MS = 200;
/** Rough speaking speed. Measure it on a live call. */
const SECONDS_PER_CHAR = 0.06;
/** No clip is recorded yet, so each one lasts no time and is skipped. */
const CLIP_SECONDS = { murmurs: 0, drums: 0, bass: 0, melody: 0, song: 0 };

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
  let waiting: string[] = [];            // messages held while the connection is down
  let ended = false;
  let grace: NodeJS.Timeout | undefined;
  const startedAt = Date.now();

  const send = (message: string) => { if (ws.readyState === WebSocket.OPEN) ws.send(message); else waiting.push(message); };

  const caller = store.caller(setup.from ?? "unknown");
  // A reconnect we don't recognise means our server restarted mid-call. It is still not a new call.
  if (setup.connectionType !== "reconnect") countCall(store, caller);
  const system = buildPrompt(caller.callCount);

  const director = createDirector({
    code: randomUUID().slice(0, 8), // for the screen: never derived from the caller or Twilio
    lastSmallThing: caller.smallThing,
    now: () => (Date.now() - startedAt) / 1000,
    secondsPerChar: SECONDS_PER_CHAR,
    clipSeconds: CLIP_SECONDS,
    limitSeconds: config.maxCallSeconds,
    write: ({ onText, ...line }) => {
      const asked = Date.now(); let first = true;
      return respond({ system, ...line, onText: (t) => { if (first) { first = false; recordTtft(Date.now() - asked); } onText(t); } });
    },
    out: {
      say: (token, last, preemptible) => send(textMessage(token, last, preemptible)),
      play: () => {},                    // needs recorded clips and Twilio's play message
      screen: () => {},                  // needs src/live/hub.ts
      voice: (v) => { if (config.racingVoice) send(voiceMessage(config.ttsProvider, v === "racing" ? config.racingVoice : config.voice)); },
      end: () => { ended = true; send(endMessage()); },
    },
  });

  const ticker = setInterval(() => { if (ws.readyState === WebSocket.OPEN) director.tick(); }, TICK_MS);

  function finish(at = Date.now()) {
    clearInterval(ticker); clearTimeout(grace);
    director.hangUp();
    if (setup.sessionId) calls.delete(setup.sessionId);
    store.saveProgress(caller, director.state);
    addMinutes(store, (at - startedAt) / 1000);
  }

  const call = {
    receive(m: any) {
      if (m.type === "prompt" && m.last !== false) director.words(m.voicePrompt);
      else if (m.type === "interrupt") director.interrupted(m.utteranceUntilInterrupt);
      else if (m.type === "dtmf") director.key();
      else if (m.type === "error") console.error("relay error", m.description);
    },
    /** Twilio reconnected after a drop: carry on with the same call. */
    resume(next: WebSocket) {
      clearTimeout(grace);
      ws = next;
      waiting.splice(0).forEach((m) => ws.send(m));
      director.stir();
    },
    disconnected(from: WebSocket, code: number) {
      if (from !== ws) return; // an old socket closing after we already resumed on a new one
      if (code === 1000 || ended) return finish();
      const droppedAt = Date.now();
      grace = setTimeout(() => finish(droppedAt), RECONNECT_GRACE_MS);
    },
  };
  if (setup.sessionId) calls.set(setup.sessionId, call);
  director.start();
  return call;
}
