import Anthropic from "@anthropic-ai/sdk";
import { config } from "../config.ts";
import { withoutGaps } from "../content.ts";
import { buildPrompt, limitFor, type Limit, type Request } from "./prompt.ts";

export interface Msg { role: "user" | "assistant"; content: string }
let client: Anthropic | undefined;

/**
 * Pass text on until the limit, then return false. The limit holds even if Claude ignores it.
 * Too many words ends in "...", like a thought she didn't finish. Extra sentences are just dropped.
 */
export function limiter(limit: Limit, onText: (t: string) => void) {
  let words = 0, sentences = 0, said = "", gap = "", full = false;
  return (chunk: string): boolean => {
    let out = "";
    for (const c of full ? "" : chunk.replace(/[*#_]/g, "")) {
      if (/\s/.test(c)) { gap = said ? " " : ""; continue; }
      if (gap || !said) {
        if (/(^|[^.])[.!?]["”’)]?$/.test(said)) sentences++;
        if (sentences >= limit.sentences) { full = true; break; }
        if (words >= limit.words) { full = true; out += "..."; break; }
        words++;
      }
      out += gap + c; said += gap + c; gap = "";
    }
    if (out) onText(out);
    return !full;
  };
}

/** The call as Claude's API needs it: the caller first, and the caller last. */
export function toMessages(history: Msg[]): Msg[] {
  const all = history.map(({ role, content }) => ({ role, content: role === "assistant" ? withoutGaps(content) : content.trim() })).filter((m) => m.content);
  while (all.length && all[0].role !== "user") all.shift();
  while (all.length && all.at(-1)!.role !== "user") all.pop();
  return all;
}

export interface Ask { history: Msg[]; request: Request; callCount: number; onText: (t: string) => void; signal?: AbortSignal; model?: string }

/**
 * Stream one line from Claude. `onText` gets text as it arrives so it can go straight to
 * ConversationRelay. Claude has no tools: code decides what happens in the game, Claude only speaks.
 * It fails fast, because the caller is waiting and there is always a fixed line to fall back on.
 */
export async function respond({ history, request, callCount, onText, signal, model = config.model }: Ask): Promise<void> {
  client ??= new Anthropic({ timeout: 6000, maxRetries: 0 });
  const body = {
    model, system: buildPrompt(request, callCount), messages: toMessages(history),
    // Current models think before they speak, and that counts towards max_tokens. So: little thinking,
    // room for it, and `limiter` keeps the line short.
    max_tokens: 1024, output_config: { effort: "low" },
  };
  const stream = client.messages.stream(body, { signal });
  const pass = limiter(limitFor(request), onText);
  let cut = false;
  stream.on("text", (t) => { if (!cut && !pass(t)) { cut = true; stream.abort(); } });
  try { await stream.finalMessage(); } catch (e) { if (!cut) throw e; }
}
