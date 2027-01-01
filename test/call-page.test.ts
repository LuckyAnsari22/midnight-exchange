import { test } from "node:test";
import assert from "node:assert/strict";
import { startServer } from "./helpers/harness.ts";

const flow = (): Promise<any> => import(new URL("../web/call/flow.js", import.meta.url).href);
const live = (event: object) => ({ type: "live", event });
const CALL = [{ type: "press" }, { type: "connecting" }, { type: "answered" }];

test("the page follows a whole call, and ends with the caller's tape", async () => {
  const { START, step, words, picture } = await flow();
  const run = (events: object[], from: any = START): any => events.reduce(step, from);
  let s = run([...CALL, live({ type: "ring" }), live({ type: "lamps", lit: 40 })]);
  assert.match(words(s).status, /noise/); assert.match(picture(s), /All 40/);
  s = run([live({ type: "reached" }), live({ type: "lamps", lit: 1 })], s);
  assert.match(words(s).status, /reached her/); assert.match(picture(s), /One lamp/);
  s = run([live({ type: "piece", piece: "drums" }), live({ type: "drift" }), live({ type: "lamps", lit: 8 })], s);
  assert.match(words(s).status, /wandering/);
  s = run([live({ type: "lamps", lit: 1 })], s);
  assert.equal(words(s).status, "She's back.");
  s = run([live({ type: "piece", piece: "bass" }), live({ type: "piece", piece: "melody" }), live({ type: "song" }), live({ type: "tape", tape: "3f9a" })], s);
  assert.deepEqual(s.pieces, ["drums", "bass", "melody"]);
  s = run([{ type: "hungup" }], s);
  assert.deepEqual([s.phase, s.tape, words(s).button], ["ended", "3f9a", "Call her again"]);
  assert.deepEqual(run([{ type: "press" }], s), { ...START, phase: "starting" }, "a new call starts clean");
});

test("before the call, the page says what this is and what to do", async () => {
  const { START, words, IDEA } = await flow();
  for (const part of [/too loud to hear you/, /Say anything/, /song/]) assert.match(IDEA, part);
  assert.ok(words(START).status.startsWith(IDEA));
});

test("late or stray events can't change a call that isn't happening", async () => {
  const { START, step } = await flow();
  for (const e of [{ type: "answered" }, { type: "hungup" }, live({ type: "song" }), { type: "nonsense" }]) assert.equal(step(START, e), START);
  const ended = [...CALL, { type: "hungup" }].reduce(step, START);
  assert.equal(step(ended, { type: "problem", why: "call" }), ended, "an error after the goodbye isn't a failed call");
});

test("every reason the server gives has its own words", async () => {
  const { START, step, words } = await flow();
  const said = ["mic", "no_mic", "not_set_up", "caller_limit", "global_budget", "busy", "offline", "call"].map((why) => words(step(START, { type: "problem", why })).status);
  assert.equal(new Set(said).size, 8);
  for (const why of [undefined, "constructor", "new reason"]) assert.equal(words(step(START, { type: "problem", why })).status, said[7]);
});

test("the front page, its files and Twilio's package are served, and it says what is set up", async () => {
  const keys = { TWILIO_ACCOUNT_SID: "AC", TWILIO_API_KEY: "SK", TWILIO_API_SECRET: "x", TWILIO_APP_SID: "AP" };
  const [on, off] = await Promise.all([startServer({ ...keys, PHONE_NUMBER: "+15550001111" }), startServer({ ...Object.fromEntries(Object.keys(keys).map((k) => [k, ""])), PHONE_NUMBER: "not a number" })]);
  try {
    const get = (path: string, port = on.port) => fetch(`http://127.0.0.1:${port}${path}`);
    assert.match(await (await get("/")).text(), /<button id="call">/);
    for (const file of ["/call/call.js", "/call/flow.js", "/sdk/twilio.min.js"]) assert.match((await get(file)).headers.get("content-type")!, /text\/javascript/, file);
    for (const bad of ["/sdk/", "/sdk/package.json", "/call/", "/index.html"]) assert.equal((await get(bad)).status, 404, bad);
    assert.deepEqual(await (await get("/call-info")).json(), { browser: true, phone: "+15550001111" });
    assert.deepEqual(await (await get("/call-info", off.port)).json(), { browser: false, phone: null });
  } finally { await Promise.all([on.stop(), off.stop()]); }
});
