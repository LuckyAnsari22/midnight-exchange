import { config } from "../config.ts";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const response = (body: string) => `<?xml version="1.0" encoding="UTF-8"?><Response>${body}</Response>`;

export function relayTwiml(): string {
  const attrs: Record<string, string> = {
    url: `wss://${config.publicHost}/relay`,
    ttsProvider: config.ttsProvider,
    voice: config.voice,
    transcriptionProvider: "Deepgram",
    interruptible: "speech",
    interruptSensitivity: "medium",
    ignoreBackchannel: "true",
    echoPromptFiltering: "true",
    profanityFilter: "false",       // default is true
    applicationReconnect: "true",   // default is false; session.ts resumes the call by sessionId
    dtmfDetection: "true",
  };
  const a = Object.entries(attrs).map(([k, v]) => `${k}="${esc(v)}"`).join(" ");
  return response(`<Connect><ConversationRelay ${a}/></Connect>`);
}

export const sayAndHangup = (text: string) => response(`<Say>${esc(text)}</Say><Hangup/>`);
