// Play the whole call in the terminal, with no Twilio. The same director runs real calls.
// Usage: npm run chat -- +15551234567 [--screen]   (the same number counts as the same caller)
// Without ANTHROPIC_API_KEY every line is the placeholder from content/lines.json.
import { randomUUID } from "node:crypto";
import { createInterface, emitKeypressEvents } from "node:readline";
import { createDirector } from "../src/call/director.ts";
import { respond } from "../src/character/llm.ts";
import { buildPrompt } from "../src/character/prompt.ts";
import { countCall } from "../src/store/limits.ts";
import { Store } from "../src/store/store.ts";
import type { Clip } from "../src/game/events.ts";

const CLIPS: Record<Clip, string> = {
  murmurs: "forty murmurs, all at once", drums: "drums", bass: "bass joins", melody: "melody joins", song: "the whole song plays",
};
const store = new Store();
const caller = store.caller(process.argv.slice(2).find((a) => a.startsWith("+")) ?? "+15550000001");
countCall(store, caller);
const system = buildPrompt(caller.callCount);
const showScreen = process.argv.includes("--screen");
const useClaude = !!process.env.ANTHROPIC_API_KEY;
const startedAt = Date.now();

console.log(`Call ${caller.callCount}. ${useClaude ? "Claude writes his reactions." : "No ANTHROPIC_API_KEY, so every line is a placeholder."}`);
console.log("Type and press Enter to speak. Say nothing to stay silent. /key presses a phone key, /quit hangs up.\n");

let speaking = false;
const line = (text: string) => { if (speaking) process.stdout.write("\n"); speaking = false; console.log(text); };
const rl = createInterface({ input: process.stdin, output: process.stdout, prompt: "" });
const ticker = setInterval(() => director.tick(), 200);
const finish = () => {
  clearInterval(ticker); rl.close();
  store.saveProgress(caller, director.state);
  line(`\n[call over: ${caller.songProgress.join(", ") || "no pieces"}]`);
  process.exit(0);
};

const director = createDirector({
  code: randomUUID().slice(0, 8), lastSmallThing: caller.smallThing, limitSeconds: 1800,
  now: () => (Date.now() - startedAt) / 1000,
  secondsPerChar: 0, // you read at your own speed, so his lines land at once
  clipSeconds: { murmurs: 2, drums: 0, bass: 0, melody: 0, song: 4 },
  write: useClaude ? (w) => respond({ system, ...w }) : null,
  out: {
    say(token, last) {
      if (token && !speaking) process.stdout.write("him: ");
      if (token) speaking = true;
      process.stdout.write(token);
      if (last) line("");
    },
    play: (clip) => line(`  [${CLIPS[clip]}]`),
    voice: () => {},
    screen: (e) => { if (showScreen) line(`  screen ${JSON.stringify(e)}`); },
    end: () => finish(),
  },
});

emitKeypressEvents(process.stdin);
process.stdin.on("keypress", () => director.stir()); // typing is not silence
rl.on("line", (text) => {
  const said = text.trim();
  if (said === "/quit") { director.hangUp(); finish(); }
  else if (said === "/key") director.key();
  else director.words(said);
});
rl.on("SIGINT", () => { director.hangUp(); finish(); });
director.start();
