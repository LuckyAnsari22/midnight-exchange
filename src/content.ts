import { readFileSync } from "node:fs";
import type { Beat, Line } from "./game/events.ts";

/** An empty `text` is a gap: Lucky hasn't said it yet, and `question` is what to ask. */
export interface Script { text: string; source: "MY_WORDS" | "TODO_LUCKY" | "VERIFIED"; question?: string }
export interface SmallThing extends Script { id: string; listenFor: string[] }

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
/** What she says to a caller in distress. The words come from docs/SAFETY.md and nowhere else. */
export const SAFETY_LINES = ["step_out", "support", "support_quiet"];
export function safetyText(doc: string): Record<string, Script> {
  return Object.fromEntries(SAFETY_LINES.map((key) => {
    const text = new RegExp(`^- \`${key}\`: (.+)$`, "m").exec(doc)?.[1].trim() ?? "TODO_LUCKY";
    if (text.startsWith("TODO_LUCKY")) return [key, { source: "TODO_LUCKY", text: "", question: `the verified ${key} text from research prompt 7` }];
    return [key, { source: "VERIFIED", text: text.replace(/^[“"]|[”"]$/g, "") }];
  }));
}
export const LINES: Record<string, Script> = { ...JSON.parse(read("content/lines.json")), ...safetyText(read("docs/SAFETY.md")) };
export const ALL_SMALL_THINGS: SmallThing[] = JSON.parse(read("content/small-things.json"));
/** Her room gains these in order, one for each finished call. A gap is simply not drawn yet. */
export const ROOM_THINGS: (Script & { id: string })[] = JSON.parse(read("content/room.json"));
/** Only the ones she can actually ask for. */
export const SMALL_THINGS = ALL_SMALL_THINGS.filter((t) => t.text);

export const fill = (text: string, thing: string) =>
  text.replaceAll("{smallThing}", thing).replace(/(^|[.!?] )([a-z])/g, (_, a, b) => a + b.toUpperCase());

/** What she says for a line. A gap is said out loud as a gap, never papered over. */
export function spoken(key: string, smallThing?: string): string {
  const { text, question } = LINES[key];
  const thing = SMALL_THINGS.find((t) => t.id === smallThing)?.text ?? "";
  return text ? fill(text, thing) : `[TODO_LUCKY: ${question}${thing ? ` (small thing: ${thing})` : ""}]`;
}
/** Remove gaps from a transcript, including one cut short, so Claude never copies them. */
export const withoutGaps = (text: string) => text.replace(/\[TODO_LUCKY[^\]]*\]?/g, "").trim();

/** A beat's own line, or the one every beat shares. */
export function script(beat: Beat, line: Line | "time_up" | "thinking" | "missing_piece" | "missing_song", smallThing?: string): string {
  const key = [`${beat}.${line}`, line].find((k) => LINES[k]);
  if (!key) throw new Error(`content/lines.json has no line for ${beat}.${line}`);
  return spoken(key, smallThing);
}

/** Lucky's approved lines, for Claude to copy: this beat's first. Drafts and gaps are never examples. */
export function examples(beat: Beat, lines = LINES): string[] {
  const mine = Object.entries(lines).filter(([, l]) => l.source === "MY_WORDS" && l.text);
  const here = ([key]: [string, Script]) => key.startsWith(`${beat}.`);
  return [...mine.filter(here), ...mine.filter((l) => !here(l))].slice(0, 5).map(([, l]) => l.text.replaceAll("{smallThing}", "that thing"));
}

/** Only the words: no capitals or punctuation, but Hindi vowel signs stay. */
const words = (s: string) => s.toLowerCase().replace(/[’‘]/g, "'").replace(/[^\p{L}\p{M}\p{N}']+/gu, " ").trim();
/** Lucky's phrases may be joined, one sentence after another, but no word may change. `myWords` is docs/MY_WORDS.md. */
export function wordProblems(lines: Record<string, Script>, myWords: string): string[] {
  const section = myWords.split("## Confirmed phrases")[1]?.split("\n## ")[0] ?? "";
  const confirmed = [...section.matchAll(/^- “(.+?)”/gm)].map((m) => ` ${words(m[1])} `);
  return Object.entries(lines).flatMap(([key, l]) => {
    if (l.source === "VERIFIED") return [];
    if (l.source !== "MY_WORDS") return [`${key}: ${l.text ? "a draft, not yet approved. " : ""}${l.question ?? ""}`];
    if (!l.text) return [`${key}: marked MY_WORDS but empty`];
    const changed = l.text.split(/\{smallThing\}|(?<=[.!?])\s+/).filter((part) => words(part)).filter((part) => !confirmed.some((c) => c.includes(` ${words(part)} `)));
    return changed.map((part) => `${key}: “${part}” isn't in docs/MY_WORDS.md word for word`);
  });
}
