import { test } from "node:test";
import assert from "node:assert/strict";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bassOnPhone, build, ffmpeg, placeholder } from "../scripts/build-audio.ts";
import { audioProblems, digest, FILES, silentWav, wavSeconds } from "../src/call/clips.ts";
import { startServer } from "./helpers/harness.ts";

const folder = () => mkdtempSync(join(tmpdir(), "one-line-test-"));
const ready = await ffmpeg(["-version"]).then(() => true, () => false);
const needsFfmpeg = { skip: ready ? false : "ffmpeg is not installed" };
const quiet = () => {};

test("placeholders, missing clips and hand-made clips cannot ship", () => {
  const dir = folder(), wav = silentWav(1);
  assert.equal(audioProblems(dir).length, FILES.length);
  assert.deepEqual(audioProblems(dir, true), []); // she has a line for a missing clip
  for (const name of FILES) writeFileSync(join(dir, `${name}.wav`), wav);
  assert.match(audioProblems(dir)[0], /not made by/);
  const list = (tones: string[]) => writeFileSync(join(dir, "manifest.json"), JSON.stringify(Object.fromEntries(FILES.map((n) => [n, { digest: digest(wav), placeholder: n === "song" ? tones : [] }]))));
  list(["bass"]);
  assert.deepEqual(audioProblems(dir), ["song is a placeholder. Missing: bass."]);
  list([]);
  assert.deepEqual(audioProblems(dir), []);
  writeFileSync(join(dir, "noise.wav"), silentWav(2));
  assert.match(audioProblems(dir).join(), /noise was not made by/);
  rmSync(dir, { recursive: true });
});

test("clips are served as WAV, and Twilio can ask if one has changed", async () => {
  const dir = folder();
  writeFileSync(join(dir, "piece-1.wav"), silentWav(1));
  const server = await startServer({ AUDIO_DIR: dir });
  try {
    const at = (name: string) => `http://127.0.0.1:${server.port}/audio/${name}`;
    const r = await fetch(at("piece-1.wav"));
    assert.equal(r.headers.get("content-type"), "audio/wav");
    assert.equal((await r.arrayBuffer()).byteLength, Number(r.headers.get("content-length")));
    assert.equal((await fetch(at("piece-1.wav"), { headers: { "if-none-match": r.headers.get("etag")! } })).status, 304);
    assert.equal((await fetch(at("hush.wav"))).status, 200);
    for (const bad of ["song.wav", "manifest.json", "..%2f..%2fpackage.json", "nope.wav"]) assert.equal((await fetch(at(bad))).status, 404, bad);
  } finally { await server.stop(); rmSync(dir, { recursive: true }); }
});

test("production refuses to start with placeholder clips", async () => {
  const dir = folder(), wav = silentWav(1);
  writeFileSync(join(dir, "song.wav"), wav);
  writeFileSync(join(dir, "manifest.json"), JSON.stringify({ song: { digest: digest(wav), placeholder: ["melody"] } }));
  const server = await startServer({ NODE_ENV: "production", AUDIO_DIR: dir });
  assert.equal(server.started, false);
  assert.match(server.output(), /song is a placeholder/);
  await server.stop(); rmSync(dir, { recursive: true });
});

test("a full set of recordings becomes clips that may ship", needsFfmpeg, async () => {
  const root = folder(), raw = join(root, "raw"), m4a = join(raw, "murmurs", "00.m4a");
  mkdirSync(join(raw, "murmurs"), { recursive: true });
  await Promise.all([placeholder.drums(join(raw, "drums.wav")), placeholder.bass(join(raw, "bass.wav")), placeholder.melody(join(raw, "melody.wav")),
    ffmpeg(["-f", "lavfi", "-i", "aevalsrc='0.3*sin(2*PI*500*t)*(0.5+0.5*sin(2*PI*t))':s=44100:d=4", "-c:a", "aac", m4a])]); // as a phone records
  for (let n = 1; n < 40; n++) copyFileSync(m4a, join(raw, "murmurs", `${n}.m4a`));
  const { files, bass } = await build(root, quiet);
  assert.deepEqual(audioProblems(join(root, "built")), []);
  assert.ok(bass);
  const length = (name: string) => wavSeconds(readFileSync(join(root, "built", `${name}.wav`)))!;
  assert.ok(Math.abs(length("noise") - 9) < 0.1 && length("song") >= 20 && length("song") <= 25);
  for (const f of files) { assert.ok(f.peak <= -3, f.name); assert.ok(existsSync(join(root, "preview", `${f.name}.phone.wav`)), f.name); }

  // A knock on the microphone must not get through, and must not replace the good clips.
  const before = readFileSync(join(root, "built", "noise.wav"));
  await ffmpeg(["-f", "lavfi", "-i", "aevalsrc='0.02*sin(2*PI*500*t)+0.9*sin(2*PI*700*t)*between(t,1,1.1)':s=44100:d=9", join(raw, "murmurs", "00-knock.wav")]);
  rmSync(m4a);
  await assert.rejects(build(root, quiet), /louder than the full crowd/);
  assert.deepEqual(readFileSync(join(root, "built", "noise.wav")), before);
  rmSync(root, { recursive: true });
});

test("parts of different lengths are refused", needsFfmpeg, async () => {
  const root = folder(); mkdirSync(join(root, "raw"));
  await ffmpeg(["-f", "lavfi", "-i", "sine=f=300:d=22", join(root, "raw", "drums.wav")]);
  await ffmpeg(["-f", "lavfi", "-i", "sine=f=300:d=24", join(root, "raw", "bass.wav")]);
  await assert.rejects(build(root, quiet), /same length.*drums 22\.00s, bass 24\.00s/);
  rmSync(root, { recursive: true });
});

test("a deep bass is reported as gone, and one with midrange is not", needsFfmpeg, async () => {
  const dir = folder(), at = (f: string) => join(dir, f);
  await Promise.all([ffmpeg(["-f", "lavfi", "-i", "aevalsrc='0.5*sin(2*PI*55*t)':d=5", at("deep.wav")]), ffmpeg(["-f", "lavfi", "-i", "aevalsrc='0.3*sin(2*PI*110*t)+0.3*sin(2*PI*440*t)+0.2*sin(2*PI*880*t)':d=5", at("mid.wav")]), placeholder.drums(at("drums.wav"))]);
  assert.equal((await bassOnPhone(at("deep.wav"), at("drums.wav"))).verdict, "gone");
  assert.equal((await bassOnPhone(at("mid.wav"), at("drums.wav"))).verdict, "fine");
  rmSync(dir, { recursive: true });
});
