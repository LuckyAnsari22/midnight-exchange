/** The one place that calls Claude. */
import Anthropic from "@anthropic-ai/sdk";
import { config } from "../config.ts";

export interface Msg { role: "user" | "assistant"; content: string }
let client: Anthropic | undefined;

/** Stream an answer. Return false from `onText` to stop early. Fails fast: a caller is waiting. */
export async function ask(o: { system: string; messages: Msg[]; onText: (t: string) => boolean | void; signal?: AbortSignal; model?: string }): Promise<void> {
  client ??= new Anthropic({ timeout: 6000, maxRetries: 0 });
  const body = {
    model: o.model ?? config.model, system: o.system, messages: o.messages,
    // Current models think before they speak, and that counts towards max_tokens. So: little thinking,
    // and room for it. `limiter` in llm.ts keeps her lines short.
    max_tokens: 1024, output_config: { effort: "low" },
  };
  const stream = client.messages.stream(body, { signal: o.signal });
  let cut = false;
  stream.on("text", (t) => { if (!cut && o.onText(t) === false) { cut = true; stream.abort(); } });
  try { await stream.finalMessage(); } catch (e) { if (!cut) throw e; }
}
