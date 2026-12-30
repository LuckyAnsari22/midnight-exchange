// Saved data has to outlive crashes, restarts and a full disk.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Store } from "../src/store/store.ts";

const folder = (run: (dir: string, file: string) => void) => {
  const dir = mkdtempSync(join(tmpdir(), "one-line-save-"));
  try { run(dir, join(dir, "state.json")); } finally { rmSync(dir, { recursive: true, force: true }); }
};
const finish = (s: Store, phone: string, tape: string) => s.saveProgress(s.caller(phone), { beat: "goodbye", stage: "", smallThing: "ramen", pieces: ["drums", "bass", "melody"], tape });

test("a restart finds every tape", () => folder((dir, file) => {
  finish(new Store(file), "+1", "3f9a");
  assert.deepEqual(new Store(file).caller("+1").tapes, ["3f9a"]);
  assert.ok(!readdirSync(dir).some((f) => f.endsWith(".tmp")), "a half-written file was left behind");
}));

test("a half-written file is put aside, and the last good copy is used", () => folder((dir, file) => {
  finish(new Store(file), "+1", "3f9a");
  new Store(file);                                  // a start keeps a good copy
  writeFileSync(file, '{"callers": {"abc');         // then the power goes
  const s = new Store(file);
  assert.deepEqual(s.caller("+1").tapes, ["3f9a"]);
  assert.equal(readdirSync(dir).filter((f) => f.includes("broken")).length, 1);
  assert.deepEqual(new Store(file).caller("+1").tapes, ["3f9a"], "the repaired file loads normally");
}));

test("a file that is missing, or whole but emptied, never replaces the good copy with nothing", () => folder((_, file) => {
  finish(new Store(file), "+1", "3f9a");
  new Store(file);
  for (const bad of ['{"callers":null}', "{}", '{"callers":[]}', '{"callers":{},"usage":7}', null]) {
    if (bad === null) rmSync(file); else writeFileSync(file, bad);
    assert.deepEqual(new Store(file).caller("+1").tapes, ["3f9a"], String(bad));
  }
}));

test("with no good copy, she still answers", () => folder((_, file) => {
  for (const bad of ["", "null", "[]", "nonsense"]) { rmSync(`${file}.good`, { force: true }); writeFileSync(file, bad); assert.deepEqual(new Store(file).db.callers, {}, bad); }
}));

test("a save that fails doesn't end the call, and is tried again", () => folder((_, file) => {
  const s = new Store(file);
  rmSync(file, { force: true }); mkdirSync(file);   // nothing can be written over a folder
  finish(s, "+1", "3f9a");
  assert.equal(s.canSave(), false);
  rmSync(file, { recursive: true });
  assert.equal(s.canSave(), true);
  assert.ok(readFileSync(file, "utf8").includes("3f9a"), "what couldn't be saved earlier is saved now");
}));
