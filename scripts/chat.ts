// Text-first harness: talk to Dot in the terminal with the same prompt, tools and memory as a real call.
// Usage: npm run chat -- +15551234567   (same number = same caller; run it again to hit "call 2")
import { createInterface } from "node:readline/promises";
import { Store } from "../src/state.ts";
import { buildSystem } from "../src/persona.ts";
import { respond, type Msg } from "../src/llm.ts";

const phone = process.argv[2] ?? "+15550000001";
const store = new Store();
const caller = store.caller(phone);
const returning = caller.callCount > 0;
store.startCall(caller);
const heard = store.rumoursFor(caller);
heard.forEach((r) => store.markHeard(caller, r));
const system = buildSystem(caller, heard, { returning });
const history: Msg[] = [];
const rl = createInterface({ input: process.stdin, output: process.stdout });

async function turn(text: string) {
  history.push({ role: "user", content: text });
  process.stdout.write("Dot: ");
  history.push(...(await respond({ system, history, store, caller, onText: (t) => process.stdout.write(t) })));
  process.stdout.write("\n");
}

await turn("*the line clicks open*");
for (;;) {
  const line = await rl.question("you: ");
  if (!line || line === "/quit") break;
  await turn(line);
}
store.save();
console.log(`\n[state] call #${caller.callCount} trust=${caller.trust} claims=${caller.claims.length}`);
rl.close();
