import { withoutGaps } from "../content.ts";
import { ask, type Msg } from "./claude.ts";
import { buildPrompt, limitFor, type Limit, type Request } from "./prompt.ts";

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

export type { Msg };
export interface Ask { history: Msg[]; request: Request; callCount: number; onText: (t: string) => void; signal?: AbortSignal; model?: string }

/** Stream one line from Claude. Claude has no tools: code decides what happens in the game, Claude only speaks. */
export const respond = ({ history, request, callCount, onText, signal, model }: Ask): Promise<void> =>
  ask({ system: buildPrompt(request, callCount), messages: toMessages(history), onText: limiter(limitFor(request), onText), signal, model });
