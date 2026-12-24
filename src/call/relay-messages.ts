/** Messages we send to Twilio ConversationRelay over the WebSocket. */
export const textMessage = (token: string, last = false, preemptible = false) =>
  JSON.stringify({ type: "text", token, last, ...(preemptible ? { preemptible } : {}) });
/** Change his voice from the next text on. Documented by Twilio; not yet run on a live call. */
export const voiceMessage = (ttsProvider: string, voice: string) =>
  JSON.stringify({ type: "config", language: { code: "en-US", ttsProvider, voice } });
export const endMessage = () => JSON.stringify({ type: "end" });
