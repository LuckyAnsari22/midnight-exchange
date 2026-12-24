import type { Caller, Store } from "../store/store.ts";
import { RESIDENTS, isPersona, type PersonaId } from "./residents.ts";
import { judgeAccusation } from "./game.ts";

/** Per-call scratch state that must never be persisted (holds a raw phone number). */
export interface SessionCtx { telegram?: string; handoff?: PersonaId; ended?: string }

export const toolDefs = [
  {
    name: "record_claim",
    description: "Record something the caller asserted, and whether you believe it is false.",
    input_schema: { type: "object" as const, properties: { text: { type: "string" }, false_claim: { type: "boolean" } }, required: ["text"] },
  },
  {
    name: "adjust_trust",
    description: "Change trust in this caller by -0.3..+0.3 (lie caught, promise kept).",
    input_schema: { type: "object" as const, properties: { delta: { type: "number" } }, required: ["delta"] },
  },
  {
    name: "seed_rumour",
    description: "Turn something fictional the caller said into town gossip for later callers. Never include real personal data.",
    input_schema: { type: "object" as const, properties: { text: { type: "string" } }, required: ["text"] },
  },
  {
    name: "send_telegram",
    description: "Queue ONE short in-world text message (a clue, a name, a time) to reach the caller after the call ends. Use at most once per call, only when it moves the story.",
    input_schema: { type: "object" as const, properties: { text: { type: "string" } }, required: ["text"] },
  },
  {
    name: "note_name",
    description: "Remember the name the caller gave.",
    input_schema: { type: "object" as const, properties: { name: { type: "string" } }, required: ["name"] },
  },
];

const only = (names: string[]) => toolDefs.filter((t) => names.includes(t.name));
const GAME = [
  { name: "patch_through", description: "Connect the caller to a resident on the same line. Say a short in-character line first.",
    input_schema: { type: "object" as const, properties: { resident: { type: "string", enum: ["abel", "harlan", "mina"] } }, required: ["resident"] } },
  { name: "accuse", description: "The caller has named who cut the line. Call this when they accuse someone.",
    input_schema: { type: "object" as const, properties: { who: { type: "string" } }, required: ["who"] } },
  { name: "reveal_clue", description: "Give the caller your clue. Only if they earned it.",
    input_schema: { type: "object" as const, properties: { id: { type: "string" } }, required: ["id"] } },
  { name: "patch_back", description: "Return the caller to Dot at the switchboard.",
    input_schema: { type: "object" as const, properties: {} } },
];
const ALL = [...toolDefs, ...GAME];
/** Dot gets the full set; residents only get what they need. */
export const toolsFor = (p: PersonaId) =>
  p === "dot" ? ALL.filter((t) => !["reveal_clue", "patch_back"].includes(t.name))
              : ALL.filter((t) => ["reveal_clue", "patch_back", "adjust_trust"].includes(t.name));

export function runTool(store: Store, c: Caller, name: string, input: any, ctx: SessionCtx = {}, persona: PersonaId = "dot"): string {
  switch (name) {
    case "record_claim": store.addClaim(c, String(input.text), input.false_claim ? false : null); return "noted";
    case "adjust_trust": store.adjustTrust(c, Math.max(-0.3, Math.min(0.3, Number(input.delta) || 0))); return `trust ${c.trust}`;
    case "seed_rumour": store.seedRumour(c, String(input.text).slice(0, 200)); return "on the board";
    case "send_telegram":
      if (ctx.telegram) return "already queued one this call";
      ctx.telegram = String(input.text).slice(0, 140); return "queued";
    case "patch_through": {
      const id = input.resident;
      if (!isPersona(id) || id === "dot") return "no such resident";
      ctx.handoff = id; c.lastResident = id; store.save();
      return `connecting to ${RESIDENTS[id].name}; say one short line as they plug in, then stop talking`;
    }
    case "patch_back": ctx.handoff = "dot"; c.lastResident = persona; store.save(); return "returning to the switchboard; say a short goodbye";
    case "reveal_clue": {
      const clue = RESIDENTS[persona].clue;
      if (!clue || input.id !== clue.id) return "that is not your clue";
      return store.addClue(c, clue.id) ? "clue given; the caller now holds it" : "they already had it";
    }
    case "accuse": {
      const v = judgeAccusation(String(input.who), c.cluesFound);
      if (v.kind === "ending") { store.endCase(c, v.ending); ctx.ended = v.ending; }
      return v.script;
    }
    case "note_name": c.nameGiven = String(input.name).slice(0, 40); store.save(); return "noted";
    default: return "unknown tool";
  }
}
