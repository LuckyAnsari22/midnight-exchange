/** Messages to and from Twilio ConversationRelay. Checked against Twilio's docs on 2026-12-25; not yet run on a live call. */

/**
 * Everything we send can be replaced by the next message, so a newer turn always stops an older one.
 * That includes her own next line, so the director sends one thing at a time and waits for it to finish.
 */
export const textMessage = (token: string, last: boolean) => JSON.stringify({ type: "text", token, last, preemptible: true });
export const playMessage = (source: string, interruptible: boolean) => JSON.stringify({ type: "play", source, loop: 1, interruptible, preemptible: true });
/** Applies to text sent afterwards, so send it between replies. */
export const voiceMessage = (ttsProvider: string, voice: string) =>
  JSON.stringify({ type: "config", language: { code: "en-US", ttsProvider, voice } });
/** From here on, a passing "yeah" or "okay" doesn't cut her off. During the noise it must. */
export const ignoreBackchannelMessage = () => JSON.stringify({ type: "config", session: { ignoreBackchannel: true } });
export const endMessage = () => JSON.stringify({ type: "end" });

export type Heard =
  | { type: "words"; text: string }
  | { type: "talking"; on: boolean }              // the caller has started or stopped making sound
  | { type: "interrupt"; heard?: string }
  | { type: "key" }
  | { type: "speaking"; on: boolean }             // her voice has started or stopped
  | { type: "played"; text: string }
  | { type: "error"; about: "voice" | "clip" | "other"; code: string };

const isOn = (v: unknown) => /^(on|true|start(ed)?|speaking)$/i.test(String(v));
/**
 * Twilio names agentSpeaking, clientSpeaking and tokens-played, but its docs don't show the messages.
 * We expect the documented `info` shape and accept a few spellings. If we are wrong, the director's timers take over.
 */
export function readMessage(m: any): Heard | null {
  if (m?.type === "prompt") return m.last === false ? { type: "talking", on: true } : { type: "words", text: String(m.voicePrompt ?? "") };
  if (m?.type === "interrupt") return { type: "interrupt", heard: typeof m.utteranceUntilInterrupt === "string" ? m.utteranceUntilInterrupt : undefined };
  if (m?.type === "dtmf") return { type: "key" };
  if (m?.type === "info") {
    const name = String(m.name).toLowerCase().replace(/[^a-z]/g, "");
    if (name === "agentspeaking") return { type: "speaking", on: isOn(m.value) };
    if (name === "clientspeaking") return { type: "talking", on: isOn(m.value) };
    if (name === "tokensplayed" && typeof m.value === "string") return { type: "played", text: m.value };
  }
  if (m?.type === "error") {
    const text = String(m.description ?? "");
    const about = /config|voice|provider|TTS for/i.test(text) ? "voice" : /type: play|media|source/i.test(text) ? "clip" : "other";
    return { type: "error", about, code: /\b64\d{3}\b/.exec(text)?.[0] ?? "no code" }; // never the text: it can quote what we sent
  }
  return null;
}
