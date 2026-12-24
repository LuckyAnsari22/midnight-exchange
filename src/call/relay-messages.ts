/** Messages we send to Twilio ConversationRelay over the WebSocket. */
export const textMessage = (token: string, last = false) => JSON.stringify({ type: "text", token, last });

/** Change the text-to-speech voice mid-call. Documented by Twilio; not yet run on a live call. */
export const voiceMessage = (ttsProvider: string, voice?: string) =>
  JSON.stringify({ type: "config", language: { code: "en-US", ttsProvider, ...(voice ? { voice } : {}) } });

export const endMessage = (handoff?: object) =>
  JSON.stringify({ type: "end", ...(handoff ? { handoffData: JSON.stringify(handoff) } : {}) });
