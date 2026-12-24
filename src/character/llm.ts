import Anthropic from "@anthropic-ai/sdk";
import { config } from "../config.ts";

export interface Msg { role: "user" | "assistant"; content: string }
let client: Anthropic | undefined;

/**
 * Stream one line from Claude. `onText` gets text as it arrives so it can go straight to
 * ConversationRelay. Claude has no tools: code decides what happens in the game, Claude only speaks.
 * It fails fast, because the caller is waiting and there is always a fixed line to fall back on.
 */
export async function respond(opts: { system: string; history: Msg[]; instruction: string; onText: (t: string) => void; signal?: AbortSignal }): Promise<void> {
  client ??= new Anthropic({ timeout: 6000, maxRetries: 0 });
  const messages = [...opts.history, { role: "user" as const, content: `*${opts.instruction}*` }]
    .filter((m) => m.content.trim()).map(({ role, content }) => ({ role, content }));
  const stream = client.messages.stream({ model: config.model, max_tokens: 120, system: opts.system, messages }, { signal: opts.signal });
  stream.on("text", opts.onText);
  await stream.finalMessage();
}
