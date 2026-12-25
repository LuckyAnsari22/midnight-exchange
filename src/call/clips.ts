/** The clips scripts/build-audio.ts makes, in assets/audio/built. We read each one's real length from its header. */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { config } from "../config.ts";
import type { Clip } from "../game/events.ts";

/** Which file each clip is. The melody has none: winning it starts the whole song. */
export const FILE_OF: Record<Clip, string> = { murmurs: "noise", drums: "piece-1", bass: "piece-2", song: "song" };
/** Everything the build makes. The click is for the screen: a lamp going quiet. */
export const FILES = [...Object.values(FILE_OF), "click"];
const path = (name: string) => join(config.audioDir, `${name}.wav`);

export type Manifest = Record<string, { digest: string; placeholder: string[] }>;
export const digest = (b: Buffer) => createHash("sha256").update(b).digest("hex").slice(0, 16);
/** Why these clips must not ship. Empty when every one was built from real recordings. */
export function audioProblems(dir: string, allowMissing = false): string[] {
  const list = join(dir, "manifest.json");
  const manifest: Manifest = existsSync(list) ? JSON.parse(readFileSync(list, "utf8")) : {};
  return FILES.flatMap((name) => {
    const at = join(dir, `${name}.wav`);
    if (!existsSync(at)) return allowMissing ? [] : [`${name} is missing. Run npm run audio.`];
    if (manifest[name]?.digest !== digest(readFileSync(at))) return [`${name} was not made by npm run audio, so nobody knows if it is real.`];
    return manifest[name].placeholder.length ? [`${name} is a placeholder. Missing: ${manifest[name].placeholder.join(", ")}.`] : [];
  });
}

/** Seconds of sound in a WAV file, or null if it isn't one. */
export function wavSeconds(b: Buffer): number | null {
  if (b.toString("latin1", 0, 4) !== "RIFF" || b.toString("latin1", 8, 12) !== "WAVE") return null;
  let bytesPerSecond = 0;
  for (let at = 12; at + 8 <= b.length;) {
    const id = b.toString("latin1", at, at + 4), size = b.readUInt32LE(at + 4);
    if (id === "fmt ") bytesPerSecond = b.readUInt32LE(at + 16);
    if (id === "data") return bytesPerSecond ? Math.min(size, b.length - at - 8) / bytesPerSecond : null;
    at += 8 + size + (size % 2);
  }
  return null;
}

/** Quiet sound, 8 kHz 16-bit mono. */
export function silentWav(seconds: number): Buffer {
  const data = Math.round(seconds * 8000) * 2, b = Buffer.alloc(44 + data);
  b.write("RIFF", 0); b.writeUInt32LE(36 + data, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(data, 40);
  return b;
}
/** Twilio has no "stop" message, but a new one replaces the current one. This one makes no sound. */
export const HUSH = "hush";
const hush = silentWav(0.1);

/** Length of each clip. Null means it is missing or unreadable, so she has a line for it instead. */
export const clipLengths = () =>
  Object.fromEntries(Object.entries(FILE_OF).map(([clip, name]) => [clip, existsSync(path(name)) ? wavSeconds(readFileSync(path(name))) : null])) as Record<Clip, number | null>;
export const clipUrl = (clip: Clip | typeof HUSH) => `https://${config.publicHost}/audio/${clip === HUSH ? HUSH : FILE_OF[clip]}.wav`;
export function clipFile(url: string): Buffer | null {
  const name = /^\/audio\/([a-z0-9-]+)\.wav$/.exec(url)?.[1] ?? "";
  if (name === HUSH) return hush;
  return FILES.includes(name) && existsSync(path(name)) ? readFileSync(path(name)) : null;
}
