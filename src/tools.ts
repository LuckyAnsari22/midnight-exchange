import type { Caller, Store } from "./state.ts";

/** Per-call scratch state that must never be persisted (holds a raw phone number). */
export interface SessionCtx { telegram?: string }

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

export function runTool(store: Store, c: Caller, name: string, input: any, ctx: SessionCtx = {}): string {
  switch (name) {
    case "record_claim": store.addClaim(c, String(input.text), input.false_claim ? false : null); return "noted";
    case "adjust_trust": store.adjustTrust(c, Math.max(-0.3, Math.min(0.3, Number(input.delta) || 0))); return `trust ${c.trust}`;
    case "seed_rumour": store.seedRumour(c, String(input.text).slice(0, 200)); return "on the board";
    case "send_telegram":
      if (ctx.telegram) return "already queued one this call";
      ctx.telegram = String(input.text).slice(0, 140); return "queued";
    case "note_name": c.nameGiven = String(input.name).slice(0, 40); store.save(); return "noted";
    default: return "unknown tool";
  }
}
