import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { config } from "../config.ts";
import type { Beat, Piece } from "../game/events.ts";
import { isTape } from "../game/tape.ts";

/** Everything we keep about a caller. Never add what they say (CLAUDE.md rule 3). */
export interface Caller {
  id: string;                  // salted hash of the phone number, never the number itself
  callCount: number;
  lastCallDate: string | null; // YYYY-MM-DD
  smallThing: string | null;   // id of the last small thing she asked them to hold
  songProgress: Piece[];       // pieces won in the last call
  tapes: string[];             // their arrangements of the song, oldest first. See game/tape.ts
}

export interface DayUsage { minutes: number; perCaller: Record<string, number> }
export interface Db { callers: Record<string, Caller>; usage: Record<string, DayUsage> }

export const day = (d = new Date()) => d.toISOString().slice(0, 10);

/** How many tapes her shelf holds. The oldest makes room. */
export const SHELF = 12;
const PIECES: Piece[] = ["drums", "bass", "melody"];
const idOrNull = (v: unknown) => (typeof v === "string" && /^[a-z0-9-]{1,40}$/.test(v) ? v : null);
const newCaller = (id: string): Caller => ({ id, callCount: 0, lastCallDate: null, smallThing: null, songProgress: [], tapes: [] });

const hashCaller = (phone: string) =>
  createHash("sha256").update(config.hashSalt + phone).digest("hex").slice(0, 16);

/** Read a saved file, keeping only the fields above. Files from Midnight Exchange also held callers' words. */
export function cleanDb(raw: any): Db {
  const callers: Db["callers"] = {};
  for (const [id, c] of Object.entries<any>(raw?.callers ?? {}))
    callers[id] = {
      id, callCount: Number(c.callCount) || 0, lastCallDate: c.lastCallDate ?? c.lastCallAt?.slice(0, 10) ?? null,
      smallThing: idOrNull(c.smallThing), tapes: (Array.isArray(c.tapes) ? c.tapes : []).filter(isTape).slice(-SHELF),
      songProgress: PIECES.filter((p) => Array.isArray(c.songProgress) && c.songProgress.includes(p)),
    };
  return { callers, usage: raw?.usage ?? raw?.world?.usage ?? {} };
}

export class Store {
  db: Db = { callers: {}, usage: {} };
  constructor(private file: string | null = config.dataFile) {
    if (file && existsSync(file)) { this.db = cleanDb(JSON.parse(readFileSync(file, "utf8"))); this.save(); }
  }
  save() {
    if (!this.file) return;
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file, JSON.stringify(this.db, null, 2));
  }
  /** The id a number or browser would have, without starting a record for it. */
  idOf(phone: string) { return hashCaller(phone); }
  caller(phone: string): Caller {
    const id = hashCaller(phone);
    return (this.db.callers[id] ??= newCaller(id));
  }
  /** Save how far a finished call got: ids and pieces only. */
  saveProgress(c: Caller, game: { beat: Beat; stage: string; smallThing: string; pieces: Piece[]; tape: string }) {
    if (game.stage === "small_thing" || !["noise", "reached"].includes(game.beat)) c.smallThing = game.smallThing;
    if (game.pieces.length) c.songProgress = game.pieces;
    if (isTape(game.tape)) c.tapes = [...c.tapes, game.tape].slice(-SHELF);
    this.save();
  }
  usage(now = new Date()): DayUsage {
    return (this.db.usage[day(now)] ??= { minutes: 0, perCaller: {} });
  }
}
