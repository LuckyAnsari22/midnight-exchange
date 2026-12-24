import Anthropic from "@anthropic-ai/sdk";
import { config } from "../config.ts";

const client = new Anthropic();
export interface Msg { role: "user" | "assistant"; content: string }

/**
 * Stream the character's next lines. `onText` gets text as it arrives so it can go straight to
 * ConversationRelay. Claude has no tools: code decides what happens in the game, Claude only speaks.
 */
export async function respond(opts: { system: string; history: Msg[]; onText: (t: string) => void; signal?: AbortSignal }): Promise<void> {
  const messages = opts.history.filter((m) => m.content.trim()).map(({ role, content }) => ({ role, content }));
  const stream = client.messages.stream({ model: config.model, max_tokens: 220, system: opts.system, messages }, { signal: opts.signal });
  stream.on("text", opts.onText);
  await stream.finalMessage();
}
