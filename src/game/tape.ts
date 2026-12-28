/**
 * A tape: the caller's own arrangement of the song. Pure.
 * Its id is four marks, one each for the opening, drums, bass and melody. Each mark says how that part
 * came back and how long it took, so the id is the whole tape and there is nothing else to look up.
 * No tape is better than another. The same id always gives the same music.
 */
import type { Piece } from "./events.ts";

/** How a part came back: they spoke, asked her something first, pressed a key, or waited with her. */
export const TOUCHES = ["spoke", "asked", "key", "waited"] as const;
export type Touch = (typeof TOUCHES)[number];
export type Part = "opening" | Piece;

/** Seconds that separate quick from slow. Guesses: check them against real calls. */
const NOISE_STEPS = [2, 4, 7], PIECE_STEPS = [12, 22, 35];

export function mark(part: Part, touch: Touch, seconds: number): string {
  const feel = (part === "opening" ? NOISE_STEPS : PIECE_STEPS).filter((s) => seconds >= s).length;
  return (TOUCHES.indexOf(touch) * 4 + feel).toString(16);
}

export const isTape = (id: unknown): id is string => typeof id === "string" && id.length === 4 && /^[0-9a-f]{4}$/.test(id);

export const BARS = 16;
/** For each piece and bar: 0 silent, 1 soft, 2 full. */
export type Arrangement = Record<Piece, number[]>;

/** Which pieces start the tape, by how the noise ended. */
const LEADS: Piece[][] = [["drums"], ["bass"], ["melody"], ["bass", "melody"]];
/** How a piece plays once it is in, repeating every five bars. The first bar always sounds. */
const PATTERNS = [[2, 2, 2, 2, 2], [2, 2, 0, 2, 2], [2, 0, 2, 0, 2], [2, 0, 0, 2, 2]];

const read = (m: string) => { const n = parseInt(m, 16); return { touch: n >> 2, feel: n & 3 }; };

export function arrange(id: string): Arrangement {
  if (!isTape(id)) throw new Error("not a tape");
  const [opening, ...pieces] = [...id].map(read);
  const song: Arrangement = { drums: [], bass: [], melody: [] };
  (["drums", "bass", "melody"] as const).forEach((piece, n) => {
    const { touch, feel } = pieces[n], leads = LEADS[opening.touch].includes(piece);
    for (let bar = 0; bar < BARS; bar++) song[piece].push(
      bar < 4 ? (leads || bar > opening.feel ? 2 : 0)                                // the opening: the lead alone, then all
      : bar < 12 ? (bar - 4 < feel ? 0 : PATTERNS[touch][(bar - 4 - feel) % 5])      // each piece in its own way
      : 2);                                                                          // the end: the whole song, always
  });
  // Nobody is left in silence: the melody hums through an empty bar.
  for (let bar = 0; bar < BARS; bar++) if (!song.drums[bar] && !song.bass[bar] && !song.melody[bar]) song.melody[bar] = 1;
  return song;
}

/** How each part came back. `within` is the most seconds it took, or null if it was longer than `over`. */
export function story(id: string) {
  if (!isTape(id)) throw new Error("not a tape");
  return [...id].map((m, n) => {
    const { touch, feel } = read(m), part = (["opening", "drums", "bass", "melody"] as const)[n], steps = n ? PIECE_STEPS : NOISE_STEPS;
    return { part, touch: TOUCHES[touch], within: steps[feel] ?? null, over: steps[feel - 1] ?? 0 };
  });
}
