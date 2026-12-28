// Draws the room into a grid of palette numbers. No browser needed, so tests can run it.
export const W = 320, H = 240;                 // the whole scene
export const LANDSCAPE = { x: 0, y: 30, w: 320, h: 180 };
export const PORTRAIT = { x: 78, y: 0, w: 180, h: 240 };

const INK = 0, NIGHT = 1, DUSK = 2, SLATE = 3, MOON = 4, LAMP = 5, CORE = 6, UMBER = 7, RUST = 8, CLAY = 9, AMBER = 10, HONEY = 11;

/** What each material looks like from dark to bright, in cold light and in warm light. */
const RAMP = {
  wall: [[INK, NIGHT, DUSK, SLATE, MOON], [UMBER, RUST, CLAY, AMBER, HONEY]],
  floor: [[INK, INK, NIGHT, DUSK, SLATE], [INK, UMBER, RUST, CLAY, AMBER]],
  wood: [[INK, INK, NIGHT, DUSK, SLATE], [INK, UMBER, UMBER, RUST, CLAY]],
  metal: [[INK, NIGHT, SLATE, MOON, CORE], [UMBER, RUST, AMBER, HONEY, CORE]],
  skin: [[NIGHT, 12, 12, 13, 13], [12, 12, 13, 13, HONEY]],
  cloth: [[INK, 15, 15, 14, 14], [15, 15, 14, 14, CLAY]],
  jeans: [[INK, NIGHT, DUSK, DUSK, SLATE], [INK, NIGHT, DUSK, DUSK, SLATE]],
  hair: [[INK, INK, INK, NIGHT, DUSK], [INK, INK, UMBER, UMBER, RUST]],
};
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((n) => (n + 0.5) / 16);

export const BOARD = { x: 139, y: 58, cell: 9, cols: 8, rows: 5 };
/** Tiny things on her mind, 5 by 5. The lamp is the light behind them. */
const ICONS = {
  bag: "01110 10001 11111 10101 11111", bottle: "00100 01110 01010 01010 01110", clock: "01110 10101 10111 10001 01110",
  cash: "11111 10001 10101 10001 11111", ask: "01110 00010 00100 00000 00100", bell: "00100 01110 01110 11111 00100",
  book: "11011 10101 10101 10101 11111", code: "01010 10001 10001 10001 01010", bowl: "01010 00101 11111 01110 01110",
  plug: "01010 01010 11111 01110 00100", message: "11111 10001 11111 00100 01000", key: "01100 10010 01100 00100 00110",
};

/** `mood`: "noise" (cold) or "song" (warm). `lit`: how many of the 40 lamps are on. `pieces`: which sound bars are filled. */
export function drawRoom(mood, { lit: lamps40 = mood === "song" ? 1 : 40, pieces = mood === "song" ? ["drums", "bass", "melody"] : [] } = {}) {
  const song = mood === "song";
  const img = new Uint8Array(W * H), mat = new Array(W * H).fill(null), lift = new Int8Array(W * H);
  const at = (x, y) => y * W + x;
  const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;

  // ---- brushes ----
  /** A material takes its colour from the light. A number is a fixed colour, for things that glow or are cut open. */
  const put = (x, y, what, up = 0) => {
    x = Math.round(x); y = Math.round(y);
    if (!inside(x, y)) return;
    const i = at(x, y);
    if (typeof what === "number") { img[i] = what; mat[i] = null; } else { mat[i] = what; lift[i] = up; }
  };
  const rect = (x, y, w, h, what, up) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) put(i, j, what, up); };
  const poly = (points, what, up) => {
    const ys = points.map((p) => p[1]);
    for (let y = Math.min(...ys); y <= Math.max(...ys); y++) {
      const cuts = [];
      points.forEach(([x1, y1], n) => { const [x2, y2] = points[(n + 1) % points.length]; if (y1 <= y !== y2 <= y) cuts.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1)); });
      cuts.sort((a, b) => a - b);
      for (let n = 0; n + 1 < cuts.length; n += 2) for (let x = Math.round(cuts[n]); x <= Math.round(cuts[n + 1]); x++) put(x, y, what, up);
    }
  };
  const oval = (cx, cy, rx, ry, what, up) => { for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) if ((x * x) / (rx * rx + rx * 0.6) + (y * y) / (ry * ry + ry * 0.6) <= 1) put(cx + x, cy + y, what, up); };
  const line = (x1, y1, x2, y2, what, up = 0, thick = 1) => {
    const n = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1), r = (thick - 1) / 2;
    for (let k = 0; k <= n; k++) { const x = x1 + ((x2 - x1) * k) / n, y = y1 + ((y2 - y1) * k) / n; if (thick < 3) rect(Math.round(x), Math.round(y), thick, thick, what, up); else oval(Math.round(x), Math.round(y), Math.floor(r), Math.floor(r), what, up); }
  };

  // ---- the house, cut open ----
  // The sawn edge is flat, with one bright line where the saw went.
  const CUT = song ? RUST : NIGHT, EDGE = song ? AMBER : SLATE;
  rect(14, 44, 242, 114, "wall");
  rect(14, 158, 242, 28, "floor");
  for (const y of [163, 170, 178]) rect(14, y, 242, 1, "floor", -1);
  [[40, 158], [96, 163], [210, 163], [64, 170], [150, 170], [232, 170], [36, 178], [118, 178], [200, 178]].forEach(([x, y]) => rect(x, y, 1, y === 178 ? 8 : 7, "floor", -1));
  rect(14, 155, 242, 3, "wood");
  // the stairwell next door, unlit
  rect(262, 44, 44, 142, INK);
  for (let s = 0; s < 7; s++) { rect(262 + s * 6, 92 + s * 14, 44 - s * 6, 142 - 48 - s * 14, NIGHT); rect(262 + s * 6, 92 + s * 14, 6, 1, song ? RUST : DUSK); }
  line(264, 72, 304, 165, song ? RUST : DUSK);
  rect(8, 36, 304, 8, CUT); rect(8, 186, 304, 8, CUT); rect(8, 44, 6, 142, CUT); rect(256, 44, 6, 142, CUT); rect(306, 44, 6, 142, CUT);
  rect(8, 36, 304, 1, EDGE); rect(8, 193, 304, 1, EDGE); rect(8, 36, 1, 158, EDGE); rect(311, 36, 1, 158, EDGE);
  // the roof: a water tank, a parapet and a wire
  rect(8, 30, 4, 6, CUT); rect(308, 30, 4, 6, CUT); rect(12, 32, 296, 1, song ? RUST : DUSK);
  rect(196, 12, 26, 20, NIGHT); rect(198, 9, 22, 3, NIGHT); rect(196, 17, 26, 1, INK); rect(196, 23, 26, 1, INK); rect(198, 32, 2, 4, NIGHT); rect(218, 32, 2, 4, NIGHT);
  line(110, 14, 110, 35, NIGHT); line(103, 17, 117, 17, NIGHT); line(105, 21, 115, 21, NIGHT);
  // the ground it stands on
  rect(0, 194, W, 1, song ? RUST : NIGHT);

  // ---- the doorway, and the stove beyond it ----
  rect(22, 72, 42, 86, "wood", 1); rect(26, 76, 34, 82, INK);
  rect(26, 122, 34, 36, NIGHT); rect(26, 120, 34, 2, song ? CLAY : SLATE);
  for (let x = 31; x < 60; x += 9) rect(x, 126, 1, 30, INK);
  for (let y = 98; y < 118; y += 7) rect(26, y, 34, 1, NIGHT);
  rect(32, 115, 24, 5, song ? CLAY : DUSK); rect(32, 115, 24, 1, song ? AMBER : MOON); rect(35, 118, 2, 1, INK); rect(51, 118, 2, 1, INK);
  rect(37, 105, 13, 8, song ? RUST : SLATE); rect(36, 104, 15, 1, song ? HONEY : MOON); rect(33, 107, 4, 1, song ? RUST : SLATE);
  [38, 41, 44, 47].forEach((x) => { put(x, 114, song ? AMBER : LAMP); put(x, 113, song ? HONEY : MOON); });
  line(46, 82, 46, 90, DUSK); oval(46, 92, 2, 2, DUSK); line(53, 82, 53, 88, DUSK); rect(51, 88, 5, 5, DUSK);

  // ---- the window, and the town asleep ----
  rect(80, 60, 50, 54, "wood", 1); rect(83, 63, 44, 48, song ? RUST : NIGHT);
  const town = (x, top, w, c) => rect(x, top, w, 111 - top, c);
  town(83, 90, 12, song ? CLAY : DUSK); town(98, 86, 14, song ? CLAY : DUSK); town(115, 92, 12, song ? CLAY : DUSK);
  rect(101, 81, 6, 5, song ? CLAY : DUSK); rect(117, 88, 5, 4, song ? CLAY : DUSK);
  const NEAR = song ? UMBER : INK;
  town(83, 100, 17, NEAR); town(104, 97, 10, NEAR); town(114, 103, 13, NEAR);
  rect(87, 95, 7, 5, NEAR); rect(119, 98, 5, 5, NEAR); line(83, 91, 104, 94, NEAR); line(104, 94, 126, 90, NEAR);
  rect(107, 101, 2, 3, AMBER);
  for (let x = 93; x < 127; x += 11) rect(x, 63, 1, 48, INK);                  // the iron grille
  rect(83, 78, 44, 1, INK); rect(78, 114, 54, 3, "wood", 2);

  // ---- the lamp board: 40 lines, all wired to one phone ----
  const b = BOARD, bw = b.cols * b.cell, bh = b.rows * b.cell;
  rect(b.x - 4, b.y - 4, bw + 7, bh + 7, "wood", 1); rect(b.x - 2, b.y - 2, bw + 3, bh + 3, INK);
  const names = Object.keys(ICONS), one = 19;
  for (let n = 0; n < 40; n++) {
    const x = b.x + (n % b.cols) * b.cell, y = b.y + Math.floor(n / b.cols) * b.cell, lit = lamps40 > 0 && (n - one + 40) % 40 < lamps40;
    rect(x, y, 8, 8, lit ? LAMP : NIGHT);
    for (const [cx, cy] of [[0, 0], [1, 0], [0, 1]]) for (const [px, py] of [[cx, cy], [7 - cx, cy], [cx, 7 - cy], [7 - cx, 7 - cy]]) put(x + px, y + py, INK); // round glass
    if (!lit) { put(x + 2, y + 2, DUSK); put(x + 3, y + 1, DUSK); continue; }
    if (song) { oval(x + 3, y + 3, 2, 2, CORE); continue; }
    ICONS[names[(n * 7 + Math.floor(n / 8)) % names.length]].split(" ").forEach((row, j) => [...row].forEach((on, i) => { if (on === "1") put(x + 1.5 + i, y + 1.5 + j, NIGHT); }));
  }
  // Every line runs into one cable, and the cable runs to the phone.
  for (let k = 0; k < 8; k++) rect(143 + k * 9, 106, 1, 4, INK);
  rect(134, 110, 73, 1, INK); rect(134, 110, 2, 62, INK); rect(127, 171, 9, 2, INK);

  // ---- dad's turntable, and three sound bars ----
  rect(218, 129, 38, 29, INK); rect(219, 130, 36, 28, "wood", 1); rect(219, 129, 36, 2, "wood", 2); rect(222, 134, 30, 21, INK);
  for (let k = 0; k < 14; k++) rect(223 + k * 2, 136 + ((k * 5) % 4 === 0 ? 2 : 0), 1, 19 - ((k * 5) % 4 === 0 ? 2 : 0), [SLATE, RUST, 14, DUSK, CLAY][k % 5]);
  rect(220, 122, 34, 7, "wood", 2); rect(221, 121, 32, 1, "metal");
  oval(234, 119, 11, 3, INK); oval(234, 119, 4, 1, song ? HONEY : DUSK); put(234, 118, song ? RUST : SLATE);
  line(250, 113, 250, 120, "metal", 1); line(250, 114, 241, 118, "metal", 1); put(224, 126, song ? HONEY : DUSK);
  for (let k = 0; k < 3; k++) {
    const x = 220 + k * 12;
    rect(x, 60, 10, 50, INK);
    const level = [7, 9, 6][k], filled = pieces.includes(["drums", "bass", "melody"][k]);
    for (let s = 0; s < 10; s++) rect(x + 2, 96 - s * 4, 6, 3, filled && s < level ? (s > 5 ? HONEY : AMBER) : NIGHT);
    const mark = ["01110 11111 10001 01110", "00001 00010 11100 11100", "00110 00101 00100 01100"][k];
    mark.split(" ").forEach((row, j) => [...row].forEach((on, i) => { if (on === "1") put(x + 2 + i, 103 + j, filled ? HONEY : MOON); }));
  }

  // ---- the bag that might not have everything in it ----
  poly([[86, 150], [104, 150], [108, 172], [83, 172]], "cloth", 0); rect(87, 147, 16, 4, INK); line(90, 147, 94, 142, "cloth"); line(94, 142, 99, 147, "cloth");
  rect(86, 161, 18, 1, "cloth", -2); rect(91, 163, 8, 6, "cloth", 1);
  rect(109, 155, 7, 17, INK); rect(110, 157, 5, 14, song ? AMBER : SLATE); rect(110, 157, 5, 8, NIGHT); rect(111, 153, 3, 3, song ? HONEY : MOON);

  // ---- the person, and the old phone ----
  oval(170, 183, 27, 2, "floor", -2); oval(123, 183, 14, 2, "floor", -2);
  poly([[112, 183], [116, 171], [130, 171], [134, 183]], "cloth", 1); rect(111, 181, 25, 2, "cloth", -1);
  rect(115, 168, 3, 3, "cloth", 1); rect(128, 168, 3, 3, "cloth", 1); oval(123, 177, 4, 4, "metal", 1); oval(123, 177, 1, 1, INK);
  // far leg, then back, then near leg: knees up, both feet flat
  line(178, 177, 164, 160, "jeans", -1, 7); line(164, 160, 162, 178, "jeans", -1, 5); rect(155, 179, 11, 4, INK);
  poly([[171, 150], [182, 149], [190, 157], [194, 170], [194, 182], [174, 182], [168, 164]], "cloth", 0);
  poly([[188, 154], [194, 170], [194, 182], [188, 182], [190, 168]], "cloth", -1);
  line(186, 177, 160, 158, "jeans", 1, 9); line(158, 160, 153, 178, "jeans", 1, 7); poly([[143, 183], [146, 179], [157, 178], [158, 183]], "metal", 0); rect(143, 183, 15, 1, INK);
  // the head hangs forward; hair is one shape
  const hx = 167, hy = 140;
  poly([[168, 147], [180, 146], [186, 152], [176, 156], [168, 153]], "cloth", 1);
  rect(hx + 1, hy + 5, 7, 6, "skin", -1); oval(hx, hy, 7, 8, "skin", 0); put(hx - 8, hy + 2, "skin", 0); put(hx - 8, hy + 3, "skin", 0);
  poly([[hx - 7, hy - 3], [hx - 9, hy - 6], [hx - 4, hy - 11], [hx + 4, hy - 11], [hx + 9, hy - 7], [hx + 11, hy], [hx + 9, hy + 7], [hx + 5, hy + 7], [hx + 3, hy - 1], [hx, hy - 4], [hx - 3, hy - 2]], "hair", 0);
  put(hx - 10, hy - 4, "hair", 0); put(hx + 12, hy + 4, "hair", 0); put(hx + 2, hy - 12, "hair", 0);
  rect(hx - 6, hy + 1, 3, 1, INK); rect(hx - 6, hy + 5, 2, 1, INK);
  // one arm props the phone against the ear
  line(181, 155, 172, 166, "cloth", 1, 6); line(171, 165, 169, 154, "cloth", 1, 5);
  const PHONE = 14;
  line(hx + 5, hy - 2, hx - 2, hy + 10, PHONE, 0, 2); rect(hx + 3, hy - 4, 5, 3, PHONE); rect(hx - 5, hy + 10, 5, 3, PHONE);
  rect(hx + 1, hy + 4, 4, 5, "skin", 1); rect(hx + 1, hy + 6, 4, 1, "skin", -1);
  // the curly cord sags from the phone to the mouthpiece
  let px = 133, py = 176;
  for (let k = 1; k <= 15; k++) { const t = k / 15, x = 133 + 29 * t, y = 176 + 26 * t - 48 * t * t + (k % 2 ? 1 : -1); line(px, py, x, y, PHONE); px = x; py = y; }

  // ---- light: it comes from the lamps, the turntable and the window, and falls off in dithered steps ----
  const far = (x, y, x1, y1, x2, y2) => Math.hypot(Math.max(x1 - x, 0, x - x2), Math.max(y1 - y, 0, y - y2) * 1.1);
  const lamps = (x, y) => far(x, y, b.x, b.y, b.x + bw, b.y + bh);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = at(x, y), m = mat[i];
    if (!m) continue;
    let level = song
      ? 1.35 + 2.1 * Math.max(0, 1 - far(x, y, 222, 62, 252, 124) / 120) + 0.5 * Math.max(0, 1 - far(x, y, 84, 64, 126, 110) / 50)
      : 0.55 + (2 + (0.9 * lamps40) / 40) * Math.max(0, 1 - lamps(x, y) / 105);
    if (m === "floor") level += 0.4;
    const soft = m === "wall" || m === "floor";
    // Flat steps, with dither only in the narrow band where one becomes the next.
    const step = Math.floor(level), edge = (level - step - 0.5) / 0.4 + 0.5;
    level = soft ? step + (edge > BAYER[(y % 4) * 4 + (x % 4)] ? 1 : 0) : Math.round(level);
    if (m === "wall") level = Math.min(level, 3); // the brightest shade is kept for things that glow
    img[i] = RAMP[m][song ? 1 : 0][Math.max(0, Math.min(4, level + lift[i]))];
  }
  return img;
}
