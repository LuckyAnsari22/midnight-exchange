/** Recorded clips: assets/audio/built/<clip>.wav. We read each one's real length from its header. */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { config } from "../config.ts";
import type { Clip } from "../game/events.ts";

const NAMES: Clip[] = ["murmurs", "drums", "bass", "melody", "song"];
const file = (clip: Clip) => join(config.audioDir, `${clip}.wav`);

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
  Object.fromEntries(NAMES.map((c) => [c, existsSync(file(c)) ? wavSeconds(readFileSync(file(c))) : null])) as Record<Clip, number | null>;
export const clipUrl = (name: Clip | typeof HUSH) => `https://${config.publicHost}/audio/${name}.wav`;
export function clipFile(path: string): Buffer | null {
  const name = /^\/audio\/([a-z]+)\.wav$/.exec(path)?.[1];
  if (name === HUSH) return hush;
  const clip = NAMES.find((c) => c === name);
  return clip && existsSync(file(clip)) ? readFileSync(file(clip)) : null;
}
