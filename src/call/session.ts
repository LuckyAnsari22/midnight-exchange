import type { WebSocket } from "ws";
import { config } from "../config.ts";
import type { Caller, Store } from "../store/store.ts";
import { recordCall } from "../store/limits.ts";
import { buildSystem, buildResident } from "../character/prompt.ts";
import { respond, type Msg } from "../character/llm.ts";
import { recordTtft } from "../metrics.ts";
import { RESIDENTS, isPersona, type PersonaId } from "../legacy/residents.ts";
import { summarize } from "../legacy/summary.ts";
import { sendTelegram } from "../legacy/sms.ts";
import type { SessionCtx } from "../legacy/tools.ts";
import { textMessage, voiceMessage, endMessage } from "./relay-messages.ts";
import { silenceWatch } from "./silence.ts";

const NUDGE: Record<PersonaId, [string, string]> = {
  dot: ["Still there, caller? The line's gone quiet.", "Static's all I'm getting. Ring me again."],
  abel: ["Are you still with me, child?", "I'll leave you to your thoughts. Goodnight."],
  harlan: ["Well? Cat got your tongue?", "Ah, to hell with it. I'm hanging up."],
  mina: ["Hello? Did you fall in the river?", "Fine. I'm going. Bye."],
};

/** Run one ConversationRelay WebSocket: one phone call, or one segment of it. */
export function handleCall(ws: WebSocket, store: Store) {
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
  let configWaiter: (() => void) | null = null;
  const ctx: SessionCtx = {};

  const say = (token: string, last = false) => { spoken += token.length; ws.send(textMessage(token, last)); };
  const elapsed = () => elapsedBefore + (Date.now() - startedAt) / 1000;

  const speechWait = () => Math.min(6000, 400 + spoken * 60); // heuristic; tokens-played could replace it

  const silence = silenceWatch({
    waitMs: () => speechWait() + config.silenceSeconds * 1000,
    line: (nudge) => NUDGE[persona][nudge],
    say: (line) => say(line, true),
    hangUp: () => endSession(),
  });

  /** In-session patch-through: change the TTS voice with a `config` message, keep the call and timer. */
  const switchVoice = (to: PersonaId) => {
    setTimeout(async () => {
      const r = RESIDENTS[to];
      ws.send(voiceMessage(r.tts.provider, r.tts.voice));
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
    setTimeout(() => ws.send(endMessage(handoff ? { persona: handoff, elapsed: elapsed(), seg } : undefined)), wait);
  };

  async function turn(userText: string) {
    if (!caller) return;
    abort = new AbortController();
    history.push({ role: "user", content: userText });
    spoken = 0;
    silence.stop();
    const t0 = Date.now();
    let first = true;
    try {
      const added = await respond({ system, history, store, caller, ctx, persona, signal: abort.signal,
        onText: (t) => { if (first) { first = false; recordTtft(Date.now() - t0); } say(t); } });
      say("", true);
      history.push(...added);
      if (ctx.ended) endSession();                 // case closed: hang up after the ending speech
      else if (ctx.handoff) config.patchMode === "handoff" ? endSession(ctx.handoff) : switchVoice(ctx.handoff);
      else silence.arm();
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
        if (m.last !== false && !ctx.handoff && !ctx.ended) { silence.reset(); abort.abort(); await turn(m.voicePrompt); }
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
    clearTimeout(timer); silence.stop();
    if (!caller) return;
    recordCall(store, caller.id, (Date.now() - startedAt) / 1000, seg === 0);
    if (!ctx.handoff) caller.summary = await summarize(history, caller.summary, caller.callCount);
    store.save();
    if (ctx.telegram && phone) await sendTelegram(phone, ctx.telegram);
  });
}
