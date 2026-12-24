import Anthropic from "@anthropic-ai/sdk";
import { config } from "../config.ts";
import { toolsFor, runTool, type SessionCtx } from "../legacy/tools.ts";
import type { PersonaId } from "../legacy/residents.ts";
import type { Caller, Store } from "../store/store.ts";

const client = new Anthropic();
export type Msg = Anthropic.MessageParam;

/**
 * Stream Dot's reply. `onText` receives text as it arrives so it can be forwarded to
 * ConversationRelay immediately. Handles tool calls in a loop. Returns the new messages.
 */
export async function respond(opts: {
  system: string; history: Msg[]; store: Store; caller: Caller;
  ctx?: SessionCtx; persona?: PersonaId; onText: (t: string) => void; signal?: AbortSignal;
}): Promise<Msg[]> {
  const out: Msg[] = [];
  for (let hop = 0; hop < 3; hop++) {
    const stream = client.messages.stream(
      { model: config.model, max_tokens: 220, system: opts.system, tools: toolsFor(opts.persona ?? "dot"), messages: [...opts.history, ...out] },
      { signal: opts.signal },
    );
    stream.on("text", opts.onText);
    const final = await stream.finalMessage();
    out.push({ role: "assistant", content: final.content });
    const uses = final.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
    if (final.stop_reason !== "tool_use" || uses.length === 0) break;
    out.push({
      role: "user",
      content: uses.map((u) => ({ type: "tool_result" as const, tool_use_id: u.id, content: runTool(opts.store, opts.caller, u.name, u.input, opts.ctx, opts.persona) })),
    });
  }
  return out;
}
