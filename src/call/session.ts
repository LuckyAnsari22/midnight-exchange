import { randomUUID } from "node:crypto";
import { WebSocket } from "ws";
import { config } from "../config.ts";
import type { Store } from "../store/store.ts";
import { addMinutes, countCall } from "../store/limits.ts";
import { respond } from "../character/llm.ts";
import { recordReply, recordTtft } from "../metrics.ts";
import { callCode } from "./browser.ts";
import { createDirector } from "./director.ts";
import { claudeSeesDistress } from "../safety/distress.ts";
import { publish } from "../live/hub.ts";
import { clipLengths, clipUrl, HUSH } from "./clips.ts";
import { endMessage, ignoreBackchannelMessage, playMessage, readMessage, textMessage, voiceMessage } from "./relay-messages.ts";

/** Twilio's three reconnect attempts take about 11 seconds. After this we treat the call as over. */
const RECONNECT_GRACE_MS = 15_000;
const TICK_MS = 200;
/** After a reconnect Twilio replays what we missed. Hear that first: it can make held lines out of date. */
const REPLAY_MS = 250;

/** Calls in progress by Twilio sessionId, so a reconnect finds its call. In memory only. */
const calls = new Map<string, Call>();
/** Calls we have answered whose WebSocket hasn't arrived yet, by Twilio's CallSid, with when to stop expecting them. */
const expected = new Map<string, number>();
const EXPECT_MS = 15_000;
const connected = (callSid: string) => [...calls.values()].some((c) => c.callSid === callSid);
/** Hold a place, or several people ringing in the same second would all get past the limit. */
export const expectCall = (callSid: string | undefined, now = Date.now()) => { if (callSid && !connected(callSid)) expected.set(callSid, now + EXPECT_MS); };
export const stopExpecting = (callSid: string | undefined) => { if (callSid) expected.delete(callSid); };
/** Calls happening now or about to. `except`: Twilio may ask twice about one call, which must not count against itself. */
export const callsInProgress = (except?: string, now = Date.now()) => {
  for (const [sid, until] of expected) if (until <= now) expected.delete(sid);
  return calls.size + expected.size - (except && (expected.has(except) || connected(except)) ? 1 : 0);
};
/** Our server is stopping. Save every call, then close with 1012, which makes Twilio reconnect instead of hanging up. */
export const handOverCalls = () => { for (const call of [...calls.values()]) call.handOver(); };

type Setup = { sessionId?: string; callSid?: string; from?: string; connectionType?: "initial" | "reconnect"; customParameters?: { code?: unknown } };
type Call = ReturnType<typeof startCall>;

/** Handle one ConversationRelay WebSocket. A call may use several if the connection drops. */
export function handleCall(ws: WebSocket, store: Store) {
  let call: Call | undefined;
  ws.on("message", (raw) => {
    let m: any;
    try { m = JSON.parse(String(raw)); } catch { return; }
    if (m.type !== "setup") { call?.receive(m); return; }
    const known = m.connectionType === "reconnect" ? calls.get(m.sessionId) : undefined;
    if (known) { call = known; known.resume(ws); }
    else { stopExpecting(m.callSid); call = startCall(ws, store, m); }
  });
  ws.on("close", (code) => call?.disconnected(ws, code));
}

function startCall(socket: WebSocket, store: Store, setup: Setup) {
  let ws = socket;
  let waiting: string[] = [];            // messages held while the connection is down
  let holding = false;                   // just reconnected: hear the replay before speaking
  let ended = false, finished = false;
  let grace: NodeJS.Timeout | undefined;
  const startedAt = Date.now();

  let heardAt: number | null = null;     // when the caller's last words arrived, until she answers
  const answered = () => { if (heardAt !== null) recordReply(Date.now() - heardAt); heardAt = null; };

  const send = (message: string) => { if (ws.readyState === WebSocket.OPEN && !holding) ws.send(message); else waiting.push(message); };

  // Her second voice, for the drift. If Twilio refuses it, the call keeps one voice: her words carry the story.
  let voice: "racing" | "calm" = "calm", oneVoice = !config.racingVoice, retried = false;
  const setVoice = (v: "racing" | "calm") => {
    if (oneVoice || v === voice) return;
    voice = v;
    send(voiceMessage(config.ttsProvider, v === "racing" ? config.racingVoice : config.voice));
  };
  function voiceRejected() {
    const wasCalm = voice === "calm";
    voice = "calm"; oneVoice = true;
    if (wasCalm && !retried && config.racingVoice) { retried = true; send(voiceMessage(config.ttsProvider, config.voice)); } // don't leave her racing
  }

  const caller = store.caller(setup.from ?? "unknown");
  // A reconnect we don't recognise means our server restarted mid-call. It is still not a new call.
  if (setup.connectionType !== "reconnect") countCall(store, caller);

  // For the screen: never derived from the caller or Twilio. A browser may choose its own, unless a call has it already.
  const asked = callCode(setup.from, setup.customParameters?.code);
  const code: string = asked && ![...calls.values()].some((c) => c.code === asked) ? asked : randomUUID().slice(0, 8);

  const director = createDirector({
    code,
    lastSmallThing: caller.smallThing,
    tapes: caller.tapes.length,
    now: () => (Date.now() - startedAt) / 1000 * config.simSpeed,
    clipSeconds: clipLengths(),
    limitSeconds: config.maxCallSeconds,
    judge: (recent) => claudeSeesDistress(recent),
    write: ({ onText, ...line }) => {
      const asked = Date.now(); let first = true;
      return respond({ ...line, callCount: caller.callCount, onText: (t) => { if (first) { first = false; recordTtft(Date.now() - asked); } onText(t); } });
    },
    out: {
      turn: () => { waiting = waiting.filter((m) => !/^\{"type":"(text|play)"/.test(m)); }, // an old line must not come out after a reconnect
      say: (token, last) => { answered(); send(textMessage(token, last)); },
      play: (clip, interruptible) => { answered(); send(playMessage(clipUrl(clip), interruptible)); },
      hush: () => send(playMessage(clipUrl(HUSH), true)),
      voice: setVoice,
      screen: (event) => { publish(event); if (event.type === "reached") send(ignoreBackchannelMessage()); },
      end: () => { ended = true; send(endMessage()); },
    },
  });

  const ticker = setInterval(() => { if (ws.readyState === WebSocket.OPEN && !holding) director.tick(); }, TICK_MS / config.simSpeed);

  function finish(at = Date.now()) {
    if (finished) return;
    finished = true;
    clearInterval(ticker); clearTimeout(grace);
    director.hangUp();
    if (setup.sessionId) calls.delete(setup.sessionId);
    store.saveProgress(caller, director.state);
    addMinutes(store, (at - startedAt) / 1000);
  }

  const call = {
    code,
    callSid: setup.callSid,
    receive(m: unknown) {
      const e = readMessage(m);
      if (!e) return;
      if (e.type === "words") { heardAt = Date.now(); director.words(e.text); }
      else if (e.type === "talking") director.talking(e.on);
      else if (e.type === "interrupt") director.interrupted(e.heard);
      else if (e.type === "key") director.key();
      else if (e.type === "speaking") director.speaking(e.on);
      else if (e.type === "played") director.played(e.text);
      else {
        console.error("relay error:", e.about, e.code);
        if (e.about === "voice") voiceRejected();
        if (e.about === "clip") director.clipFailed();
      }
    },
    handOver() { finish(); ws.close(1012); },
    /** Twilio reconnected after a drop: carry on with the same call. */
    resume(next: WebSocket) {
      clearTimeout(grace);
      ws = next;
      director.stir();
      holding = true;
      setTimeout(() => { holding = false; if (ws === next) waiting.splice(0).forEach(send); }, REPLAY_MS / config.simSpeed);
    },
    disconnected(from: WebSocket, code: number) {
      if (from !== ws || finished) return; // an old socket closing after we already resumed on a new one
      if (code === 1000 || ended) return finish();
      heardAt = null; // a dropped line is not a slow reply
      const droppedAt = Date.now();
      grace = setTimeout(() => finish(droppedAt), RECONNECT_GRACE_MS);
    },
  };
  if (setup.sessionId) calls.set(setup.sessionId, call);
  director.start();
  return call;
}
