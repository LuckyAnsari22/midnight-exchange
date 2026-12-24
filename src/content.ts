import { readFileSync } from "node:fs";
import type { Beat, Line } from "./game/events.ts";

export interface Script { text: string; source: "MY_WORDS" | "TODO_LUCKY"; claude?: string }
export interface SmallThing { id: string; text: string; source: Script["source"]; listenFor: string[] }

const load = (file: string) => JSON.parse(readFileSync(new URL(`../content/${file}`, import.meta.url), "utf8"));
export const LINES: Record<string, Script> = load("lines.json");
export const SMALL_THINGS: SmallThing[] = load("small-things.json");

/** Fixed text for a line. When `claude` is set, Claude writes it and the text is the fallback. */
export function script(beat: Beat, line: Line | "time_up", smallThing?: string): Script {
  const found = LINES[`${beat}.${line}`] ?? LINES[line];
  if (!found) throw new Error(`content/lines.json has no line for ${beat}.${line}`);
  const thing = SMALL_THINGS.find((t) => t.id === smallThing)?.text ?? "";
  const filled = found.text.replace("{smallThing}", thing);
  return { ...found, text: filled.replace(/(^|[.!?] )([a-z])/g, (_, a, b) => a + b.toUpperCase()) };
}
