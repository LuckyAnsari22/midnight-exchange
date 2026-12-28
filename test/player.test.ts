import { test } from "node:test";
import assert from "node:assert/strict";
import { arrange, BARS, story, TOUCHES } from "../src/game/tape.ts";

const load = (): Promise<any> => import(new URL("../web/player/cassette.js", import.meta.url).href);
const tape = (id: string) => ({ tape: id, bars: BARS, ...arrange(id), story: story(id) });

test("the cassette shows one lamp for each bar: full, soft or dark, told apart by shape", async () => {
  const { drawCassette, LAMPS, PIECES, W, H } = await load();
  for (const id of ["0000", "3f9a", "cfff", "7b1e", "8c4d"]) {
    const t: any = tape(id), img: Uint8Array = drawCassette(t);
    assert.equal(img.length, W * H); assert.ok(img.every((c) => c < 16));
    PIECES.forEach((p: string, row: number) => t[p].forEach((level: number, bar: number) => {
      const lit = (dx: number, dy: number) => [10, 11].includes(img[(LAMPS.y + row * LAMPS.cell + dy) * W + LAMPS.x + bar * LAMPS.cell + dx]);
      assert.deepEqual([lit(3, 3), lit(1, 3)], [level > 0, level === 2], `${id} ${p} bar ${bar + 1}`);
    }));
  }
});

test("each way of ending the noise gives a different shell, and every digit can be drawn", async () => {
  const { drawCassette, W } = await load();
  assert.equal(new Set(TOUCHES.map((_, n) => drawCassette(tape(`${(n * 4).toString(16)}000`))[60 * W + 5])).size, 4);
  const labels = [..."0123456789abcdef"].map((d) => { const img = drawCassette(tape(`000${d}`)); return Array.from({ length: 14 }, (_, y) => img.slice((12 + y) * W + 56, (12 + y) * W + 66).join()).join(); });
  assert.equal(new Set(labels).size, 16);
});
