import { config } from "../config.ts";
import { RESIDENTS, type PersonaId } from "../legacy/residents.ts";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

export function relayTwiml(persona: PersonaId = "dot", elapsed = 0, seg = 0): string {
  const r = RESIDENTS[persona];
  const attrs: Record<string, string> = {
    url: `wss://${config.publicHost}/relay`,
    ttsProvider: r.tts.provider,
    ...(r.tts.voice ? { voice: r.tts.voice } : {}),
    transcriptionProvider: "Deepgram",
    interruptible: "speech",
    interruptSensitivity: "medium",
    ignoreBackchannel: "true",
    echoPromptFiltering: "true",
    profanityFilter: "false",       // default is true; it would asterisk Dot's swearing
    applicationReconnect: "true",   // default is false
    dtmfDetection: "true",
    events: "tokens-played config-updated",
  };
  const a = Object.entries(attrs).map(([k, v]) => `${k}="${esc(v)}"`).join(" ");
  const p = (n: string, v: string | number) => `<Parameter name="${n}" value="${esc(String(v))}"/>`;
  // action: when the relay session ends, Twilio requests /handoff with HandoffData (unverified live).
  return `<?xml version="1.0" encoding="UTF-8"?><Response><Connect action="https://${config.publicHost}/handoff"><ConversationRelay ${a}>${p("persona", persona)}${p("elapsed", elapsed)}${p("seg", seg)}</ConversationRelay></Connect></Response>`;
}

export function sayAndHangup(text: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?><Response><Say>${esc(text)}</Say><Hangup/></Response>`;
}

export const hangup = () => `<?xml version="1.0" encoding="UTF-8"?><Response><Hangup/></Response>`;
