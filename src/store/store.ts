import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { config } from "../config.ts";

export interface Claim { id: string; text: string; truth: boolean | null; calledOut: boolean }
export interface Promise_ { text: string; dueCall: number; kept: boolean | null }

export interface Caller {
  id: string;            // salted hash of the phone number, never the number itself
  callCount: number;
  nameGiven: string | null;
  trust: number;         // 0..1
  claims: Claim[];
  promises: Promise_[];
  rumoursSeeded: string[];
  rumoursHeard: string[];
  unlocks: string[];
  lastCallAt: string | null;
  summary: string;
  cluesFound: string[];
  ending: string | null;
  lastResident: string | null;
}

export interface Rumour { id: string; text: string; from: string; heardBy: string[] }

export interface World { endings?: Record<string, number>; rumours: Rumour[]; usage: Record<string, { minutes: number; perCaller: Record<string, number> }> }

export interface Db { callers: Record<string, Caller>; world: World }

export const hashCaller = (phone: string) =>
  createHash("sha256").update(config.hashSalt + phone).digest("hex").slice(0, 16);

export const newCaller = (id: string): Caller => ({
  id, callCount: 0, nameGiven: null, trust: 0.5, claims: [], promises: [],
  rumoursSeeded: [], rumoursHeard: [], unlocks: [], lastCallAt: null, summary: "",
  cluesFound: [], ending: null, lastResident: null,
});

export class Store {
  db: Db = { callers: {}, world: { rumours: [], usage: {} } };
  constructor(private file: string | null = config.dataFile) {
    if (file && existsSync(file)) this.db = JSON.parse(readFileSync(file, "utf8"));
  }
  save() {
    if (!this.file) return;
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file, JSON.stringify(this.db, null, 2));
  }
  caller(phone: string): Caller {
    const id = hashCaller(phone);
    return (this.db.callers[id] ??= newCaller(id));
  }
  startCall(c: Caller, now = new Date()) {
    c.callCount += 1;
    c.lastCallAt = now.toISOString();
    this.save();
  }
  addClaim(c: Caller, text: string, truth: boolean | null = null): Claim {
    const claim = { id: `c${c.claims.length + 1}`, text, truth, calledOut: false };
    c.claims.push(claim);
    this.save();
    return claim;
  }
  addClue(c: Caller, id: string): boolean {
    if (c.cluesFound.includes(id)) return false;
    c.cluesFound.push(id); this.save(); return true;
  }
  endCase(c: Caller, ending: string) {
    c.ending = ending;
    const w = (this.db.world.endings ??= {});
    w[ending] = (w[ending] ?? 0) + 1;
    this.save();
  }
  adjustTrust(c: Caller, delta: number) {
    c.trust = Math.min(1, Math.max(0, +(c.trust + delta).toFixed(3)));
    this.save();
  }
  // Fictional claims become town rumours. Callers must never see another caller's identity.
  seedRumour(c: Caller, text: string): Rumour {
    const r: Rumour = { id: `r${this.db.world.rumours.length + 1}`, text, from: c.id, heardBy: [] };
    this.db.world.rumours.push(r);
    c.rumoursSeeded.push(r.id);
    this.save();
    return r;
  }
  rumoursFor(c: Caller, limit = 2): Rumour[] {
    return this.db.world.rumours
      .filter((r) => r.from !== c.id && !r.heardBy.includes(c.id))
      .slice(-limit);
  }
  markHeard(c: Caller, r: Rumour) {
    r.heardBy.push(c.id);
    c.rumoursHeard.push(r.id);
    this.save();
  }
}
