// Draws a tape as a cassette, into a grid of palette numbers. No browser needed, so tests can run it.
export const W = 180, H = 116;
export const PIECES = ["drums", "bass", "melody"];
/** Where the lamps are: one for each bar, one row for each piece. */
export const LAMPS = { x: 23, y: 33, cell: 9 };

const INK = 0, NIGHT = 1, DUSK = 2, SLATE = 3, MOON = 4, CORE = 6, UMBER = 7, RUST = 8, CLAY = 9, AMBER = 10, HONEY = 11, CLOTH = 14, CLOTH_DARK = 15;
/** The shell and its shaded side, by how the noise ended. */
const SHELLS = { spoke: [CLAY, RUST], asked: [CLOTH, CLOTH_DARK], key: [SLATE, DUSK], waited: [DUSK, NIGHT] };
const DIGITS = {
  0: "01110 10001 10011 10101 11001 10001 01110", 1: "00100 01100 00100 00100 00100 00100 01110", 2: "01110 10001 00001 00110 01000 10000 11111",
  3: "11110 00001 00001 01110 00001 00001 11110", 4: "00010 00110 01010 10010 11111 00010 00010", 5: "11111 10000 11110 00001 00001 10001 01110",
  6: "00110 01000 10000 11110 10001 10001 01110", 7: "11111 00001 00010 00100 00100 01000 01000", 8: "01110 10001 10001 01110 10001 10001 01110",
  9: "01110 10001 10001 01111 00001 00010 01100", a: "00000 00000 01110 00001 01111 10001 01111", b: "10000 10000 11110 10001 10001 10001 11110",
  c: "00000 00000 01111 10000 10000 10000 01111", d: "00001 00001 01111 10001 10001 10001 01111", e: "00000 00000 01110 10001 11111 10000 01110", f: "00110 01001 01000 11100 01000 01000 01000",
};
const MARKS = ["00000 01110 11111 10001 01110", "00001 00010 11100 11100 11000", "00110 00101 00100 01100 01100"];

/** `tape` is what /tape/<id>.json returns. `done` runs from 0 to 1, `bar` is the bar playing now or -1, `turn` is the reels' position. */
export function drawCassette(tape, { done = 0, bar = -1, turn = 0 } = {}) {
  const img = new Uint8Array(W * H).fill(INK);
  const put = (x, y, c) => { if (x >= 0 && y >= 0 && x < W && y < H) img[y * W + x] = c; };
  const rect = (x, y, w, h, c) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) put(i, j, c); };
  const disc = (cx, cy, r, c) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.6) put(cx + x, cy + y, c); };
  const glyph = (rows, x, y, c, size = 1) => rows.split(" ").forEach((row, j) => [...row].forEach((on, i) => { if (on === "1") rect(x + i * size, y + j * size, size, size, c); }));
  const [shell, shade] = SHELLS[tape.story[0].touch];

  // the shell, lit from above
  rect(2, 4, 176, 108, shell); rect(4, 2, 172, 112, shell);
  rect(4, 2, 172, 1, shade === NIGHT ? SLATE : HONEY); rect(4, 113, 172, 1, shade); rect(2, 110, 176, 2, shade);
  for (const [x, y] of [[5, 5], [172, 5], [5, 107], [172, 107]]) { rect(x, y, 3, 3, INK); put(x + 1, y + 1, SLATE); }

  // the paper label: the tape's id, and one stripe more the longer the noise went on
  rect(11, 9, 158, 19, HONEY); rect(11, 27, 158, 1, AMBER);
  [...tape.tape].forEach((d, n) => glyph(DIGITS[d], 17 + n * 13, 12, INK, 2));
  const stripes = 1 + [0, 2, 4, 7].indexOf(tape.story[0].over);
  for (let n = 0; n < stripes; n++) rect(78, 12 + n * 4, 85, 2, shade === NIGHT ? DUSK : shade);

  // the song, one lamp a bar
  rect(11, 30, 158, 32, INK);
  PIECES.forEach((piece, row) => {
    const y = LAMPS.y + row * LAMPS.cell;
    glyph(MARKS[row], 14, y + 1, MOON);
    tape[piece].forEach((level, n) => {
      const x = LAMPS.x + n * LAMPS.cell;
      if (n === bar) rect(x - 1, y - 1, 9, 9, DUSK);
      rect(x + 1, y, 5, 7, level === 2 ? AMBER : NIGHT); rect(x, y + 1, 7, 5, level === 2 ? AMBER : NIGHT);
      if (level === 2) rect(x + 2, y + 2, 3, 3, HONEY);
      else if (level === 1) rect(x + 2, y + 2, 3, 3, AMBER);        // soft: only the middle is lit
      else put(x + 2, y + 1, n === bar ? SLATE : DUSK);             // silent: a dark bulb
    });
  });
  if (bar >= 0) { const x = LAMPS.x + bar * LAMPS.cell; rect(x + 1, 30, 5, 1, CORE); rect(x + 2, 31, 3, 1, CORE); }

  // the window: tape winds from the left reel to the right one
  rect(38, 66, 104, 24, shade); rect(39, 67, 102, 22, INK);
  rect(80, 84, 20, 1, RUST);
  [[60, 1 - done], [120, done]].forEach(([x, wound]) => {
    disc(x, 78, 5 + Math.round(5 * wound), UMBER); disc(x, 78, 4 + Math.round(5 * wound), RUST);
    disc(x, 78, 4, HONEY); disc(x, 78, 2, INK);
    for (const [dx, dy] of turn % 2 ? [[2, 2], [-2, 2], [2, -2], [-2, -2]] : [[3, 0], [-3, 0], [0, 3], [0, -3]]) put(x + dx, 78 + dy, INK);
  });

  // the thicker edge the player grips
  for (let y = 0; y < 18; y++) rect(36 - (y >> 2), 96 + y, 108 + (y >> 2) * 2, 1, y ? shade : INK);
  for (const x of [52, 74, 102, 124]) { disc(x, 105, 2, INK); }
  return img;
}
