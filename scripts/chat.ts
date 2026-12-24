// Talk to the character in the terminal, with the same prompt as a real call. Needs ANTHROPIC_API_KEY.
// Usage: npm run chat -- +15551234567   (the same number counts as the same caller)
import { createInterface } from "node:readline/promises";
import { Store } from "../src/store/store.ts";
import { countCall } from "../src/store/limits.ts";
import { buildPrompt } from "../src/character/prompt.ts";
import { respond, type Msg } from "../src/character/llm.ts";

const store = new Store();
const caller = store.caller(process.argv[2]?.startsWith("+") ? process.argv[2] : "+15550000001");
countCall(store, caller);
const system = buildPrompt(caller.callCount);
const history: Msg[] = [];
const rl = createInterface({ input: process.stdin, output: process.stdout });

let line = "*the line clicks open*";
while (line && line !== "/quit") {
  history.push({ role: "user", content: line });
  const reply: Msg = { role: "assistant", content: "" };
  process.stdout.write("him: ");
  await respond({ system, history, onText: (t) => { reply.content += t; process.stdout.write(t); } });
  history.push(reply);
  line = await rl.question("\nyou: ");
}
console.log(`\n[call ${caller.callCount}]`);
rl.close();
