/** Messages we send to Twilio ConversationRelay over the WebSocket. */
export const textMessage = (token: string, last = false) => JSON.stringify({ type: "text", token, last });
export const endMessage = () => JSON.stringify({ type: "end" });
