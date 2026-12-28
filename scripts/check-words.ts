// npm run words: fails while anything Lucky has to say or approve is still missing.
import { existsSync, readFileSync } from "node:fs";
import { ALL_SMALL_THINGS, LINES, ROOM_THINGS, wordProblems } from "../src/content.ts";

const at = (path: string) => new URL(`../${path}`, import.meta.url);
const things = Object.fromEntries(ALL_SMALL_THINGS.map((t) => [`small thing "${t.id}"`, t]));
const room = Object.fromEntries(ROOM_THINGS.map((t) => [`room "${t.id}"`, t]));
const problems = wordProblems({ ...LINES, ...things, ...room }, readFileSync(at("docs/MY_WORDS.md"), "utf8"));

const marks = ["docs/CALL_SCRIPT.md", "docs/MY_WORDS.md", "assets/audio/LICENSE-AUDIO.md"].filter((f) => existsSync(at(f)))
  .map((f) => ({ f, n: readFileSync(at(f), "utf8").split("TODO_LUCKY").length - 1 })).filter(({ n }) => n);

if (!problems.length && !marks.length) console.log("Every line is Lucky's.");
else {
  if (problems.length) console.log(`${problems.length} things still need Lucky:\n${problems.map((p) => `- ${p}`).join("\n")}`);
  for (const { f, n } of marks) console.log(`${f}: ${n} TODO_LUCKY left`);
  process.exitCode = 1;
}
