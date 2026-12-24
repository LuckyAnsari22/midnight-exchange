// Text-first harness: play the whole game in the terminal with the same prompts, tools, memory
// and patch-through handoffs as a real call.
// Usage: npm run chat -- +15551234567 [--demo]   (same number = same caller; rerun for "call 2")
import { createInterface } from "node:readline/promises";
import { Store } from "../src/store/store.ts";
import { buildSystem, buildResident } from "../src/character/prompt.ts";
import { respond, type Msg } from "../src/character/llm.ts";
import { RESIDENTS, type PersonaId } from "../src/legacy/residents.ts";
import { seedDemo } from "../src/legacy/demo.ts";

const phone = process.argv[2]?.startsWith("+") ? process.argv[2] : "+15550000001";
const store = new Store();
const caller = store.caller(phone);
if (process.argv.includes("--demo")) seedDemo(store, caller);
const returning = caller.callCount > 0;
store.startCall(caller);
const rl = createInterface({ input: process.stdin, output: process.stdout });

let persona: PersonaId = "dot";
let first = true;
let quit = false;

while (!quit) {
  const heard = persona === "dot" ? store.rumoursFor(caller) : [];
  heard.forEach((r) => store.markHeard(caller, r));
  const system = persona === "dot" ? buildSystem(caller, heard, { returning }) : buildResident(persona, caller);
  const ctx: import("../src/legacy/tools.ts").SessionCtx = {};
  const history: Msg[] = [];
  const turn = async (text: string) => {
    history.push({ role: "user", content: text });
    process.stdout.write(`${RESIDENTS[persona].name}: `);
    history.push(...(await respond({ system, history, store, caller, ctx, persona, onText: (t) => process.stdout.write(t) })));
    process.stdout.write("\n");
  };
  await turn(first ? "*the line clicks open*" : "*a plug clicks into the board*");
  first = false;
  while (!ctx.handoff && !ctx.ended) {
    const line = await rl.question("you: ");
    if (!line || line === "/quit") { quit = true; break; }
    await turn(line);
  }
  if (ctx.ended) { console.log(`\n[case closed: ${ctx.ended}]`); break; }
  if (ctx.handoff) { console.log(`\n--- click: patched through to ${RESIDENTS[ctx.handoff].name} ---\n`); persona = ctx.handoff; }
}
store.save();
console.log(`\n[state] call #${caller.callCount} trust=${caller.trust} clues=${caller.cluesFound.join(",") || "none"} ending=${caller.ending ?? "none"}`);
rl.close();
