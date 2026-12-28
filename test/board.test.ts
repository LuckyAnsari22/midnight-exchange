import { test } from "node:test";
import assert from "node:assert/strict";
import { arrange, story } from "../src/game/tape.ts";
import { startServer } from "./helpers/harness.ts";

// Plain JavaScript for the browser, so it has no types.
const load = (file: string): Promise<any> => import(new URL(`../web/board/${file}`, import.meta.url).href);

test("each palette has 16 different colours, and the room uses no others", async () => {
  const { PALETTES, JOBS } = await load("palettes.js"), { drawRoom, W, H } = await load("room.js");
  assert.equal(JOBS.length, 16);
  for (const [name, colours] of Object.entries<string[]>(PALETTES)) {
    assert.equal(new Set(colours).size, 16, name);
    for (const c of colours) assert.match(c, /^#[0-9a-f]{6}$/, name);
  }
  for (const mood of ["noise", "song"]) {
    const scene: Uint8Array = drawRoom(mood);
    assert.equal(scene.length, W * H);
    assert.ok(scene.every((c) => c < 16), mood);
  }
});

test("40 lamps are lit in the noise, and one in the song", async () => {
  const { drawRoom, BOARD: b, W } = await load("room.js");
  assert.equal(b.cols * b.rows, 40);
  const lit = (mood: string) => {
    const scene = drawRoom(mood); let n = 0;
    for (let k = 0; k < 40; k++) if (scene[(b.y + Math.floor(k / b.cols) * b.cell) * W + b.x + (k % b.cols) * b.cell + 2] === 5) n++; // the top of the glass
    return n;
  };
  assert.deepEqual([lit("noise"), lit("song")], [40, 1]);
});

test("the lamps and sound bars follow the call", async () => {
  const { drawRoom, BOARD: b, W } = await load("room.js");
  const lamps = (scene: Uint8Array) => Array.from({ length: 40 }, (_, k) => scene[(b.y + Math.floor(k / b.cols) * b.cell) * W + b.x + (k % b.cols) * b.cell + 2] === 5).filter(Boolean).length;
  for (const lit of [0, 1, 8, 40]) assert.equal(lamps(drawRoom("noise", { lit })), lit);
  const bar = (scene: Uint8Array, k: number) => scene[96 * W + 222 + k * 12] === 10; // the lowest step of a bar
  const scene = drawRoom("noise", { lit: 1, pieces: ["drums", "melody"] });
  assert.deepEqual([0, 1, 2].map((k) => bar(scene, k)), [true, false, true]);
});

test("the server shows the screen, and only its own files", async () => {
  const server = await startServer();
  try {
    const get = (path: string) => fetch(`http://127.0.0.1:${server.port}${path}`);
    assert.match((await get("/board")).headers.get("content-type")!, /text\/html/);
    assert.match((await get("/board/room.js")).headers.get("content-type")!, /text\/javascript/);
    for (const bad of ["/board/..%2f..%2fpackage.json", "/board/nope.js", "/board/constructor"]) assert.equal((await get(bad)).status, 404, bad);
  } finally { await server.stop(); }
});

test("anyone with a tape's id can read its arrangement, and nothing else", async () => {
  const server = await startServer();
  try {
    const get = (id: string) => fetch(`http://127.0.0.1:${server.port}/tape/${id}`);
    assert.deepEqual(await (await get("3f9a.json")).json(), { tape: "3f9a", bars: 16, ...arrange("3f9a"), story: story("3f9a") });
    assert.match((await get("3f9a")).headers.get("content-type")!, /text\/html/);
    for (const file of ["player.js", "cassette.js", "sound.js"]) assert.match((await fetch(`http://127.0.0.1:${server.port}/player/${file}`)).headers.get("content-type")!, /text\/javascript/, file);
    for (const bad of ["", "3f9", "zzzz", "zzzz.json", "3f9a/x", "3f9a.js", ".json"]) assert.equal((await get(bad)).status, 404, bad);
  } finally { await server.stop(); }
});
