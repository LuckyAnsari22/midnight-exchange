import { config } from "../config.ts";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const response = (body: string) => `<?xml version="1.0" encoding="UTF-8"?><Response>${body}</Response>`;

/** `code` is the name a browser gave its own call. It comes back to us in the `setup` message. */
export function relayTwiml(code?: string | null): string {
  const attrs: Record<string, string> = {
    url: `wss://${config.publicHost}/relay`,
    ttsProvider: config.ttsProvider,
    voice: config.voice,
    transcriptionProvider: "Deepgram",
    interruptible: "any",           // speech or a key press stops her
    reportInputDuringAgentSpeech: "any", // default is none, which would hide distress during the song
    partialPrompts: "true",         // we hear about speech as it starts, not when it ends
    events: "speaker-events tokens-played", // when her voice starts and stops, and what was heard
    interruptSensitivity: "medium",
    ignoreBackchannel: "false",     // so "okay" stops the noise; session.ts turns it on afterwards
    echoPromptFiltering: "true",
    profanityFilter: "false",       // default is true
    applicationReconnect: "true",   // default is false; session.ts resumes the call by sessionId
    dtmfDetection: "true",
  };
  const a = Object.entries(attrs).map(([k, v]) => `${k}="${esc(v)}"`).join(" ");
  // Without an action, a session that fails to connect just goes silent and hangs up.
  return response(`<Connect action="https://${esc(config.publicHost)}/ended" method="POST">${code ? `<ConversationRelay ${a}><Parameter name="code" value="${esc(code)}"/></ConversationRelay>` : `<ConversationRelay ${a}/>`}</Connect>`);
}

export const hangup = () => response("<Hangup/>");
export const sayAndHangup = (text: string) => response(`<Say>${esc(text)}</Say><Hangup/>`);
