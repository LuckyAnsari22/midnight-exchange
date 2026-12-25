// Turns the recordings in assets/audio/raw into the clips the call plays. Needs ffmpeg.
// Usage: npm run audio              build everything (a missing recording becomes a placeholder tone)
//        npm run audio -- --check   fail if anything is missing, changed by hand, or still a placeholder
//
// Put the recordings here. Any format ffmpeg reads is fine, such as .m4a from a phone.
//   assets/audio/raw/murmurs/   40 files, any names
//   assets/audio/raw/drums.*  bass.*  melody.*   the same length, 20 to 25 seconds
//
// Out: assets/audio/built/ (what Twilio plays) and assets/audio/preview/ (how it sounds on a phone).
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { audioProblems, digest, FILES, type Manifest } from "../src/call/clips.ts";

const MURMURS = 40, NOISE = 9, ALL_IN = 7;     // the last murmur joins after 7 seconds
const PIECE = 6;                               // the call is short, so a won piece plays only its first seconds
const MIN = 20, MAX = 25, PLACEHOLDER = 22;    // seconds of song
const CEILING = -3;                            // dB: no peak goes above this
const LOUD = { noise: -20, song: -17 };        // dB: average level inside the phone band
const RATE = 48_000, PHONE_RATE = 8000;
const STEMS = ["drums", "bass", "melody"] as const;
type Stem = (typeof STEMS)[number];

/** What a phone line keeps: about 300 to 3400 Hz. Steep, like the real thing. */
const PHONE = "highpass=f=300,highpass=f=300,lowpass=f=3400,lowpass=f=3400";
/** Hold every peak under the ceiling, without adding any loudness back. */
const LIMIT = `alimiter=limit=${(10 ** ((CEILING - 0.5) / 20)).toFixed(4)}:attack=5:release=60:level=disabled`;
const WAV = ["-ar", String(PHONE_RATE), "-ac", "1", "-c:a", "pcm_s16le", "-map_metadata", "-1", "-fflags", "+bitexact"];

const FFMPEG = process.env.FFMPEG || "ffmpeg";
export function ffmpeg(args: string[]): Promise<Buffer> {
  return new Promise((done, fail) => {
    const p = spawn(FFMPEG, ["-hide_banner", "-nostdin", "-loglevel", "error", "-y", ...args]);
    const out: Buffer[] = []; let err = "";
    p.stdout.on("data", (d) => out.push(d)); p.stderr.on("data", (d) => (err += d));
    p.on("error", () => fail(new Error("ffmpeg was not found. Install it, or set FFMPEG to the full path of ffmpeg.exe.")));
    p.on("close", (code) => (code ? fail(new Error(`ffmpeg: ${err.trim().split("\n").slice(-3).join(" ")}`)) : done(Buffer.concat(out))));
  });
}

// ---- measuring ----
const db = (x: number) => 20 * Math.log10(Math.max(x, 1e-6));
const rms = (s: Float32Array) => db(Math.sqrt(s.reduce((n, x) => n + x * x, 0) / Math.max(1, s.length)));
const peak = (s: Float32Array) => db(s.reduce((n, x) => Math.max(n, Math.abs(x)), 0));
async function samples(file: string, filter = "anull", rate = RATE): Promise<Float32Array> {
  const b = await ffmpeg(["-i", file, "-af", filter, "-ac", "1", "-ar", String(rate), "-f", "f32le", "-"]);
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length - (b.length % 4))));
}
/** How far the loudest tenth of a second stands above the full crowd at the end. */
function loudestMoment(s: Float32Array, rate: number) {
  const n = rate / 10, crowd = rms(s.slice(ALL_IN * rate, -rate / 2));
  let most = 0;
  for (let i = 0; i + n <= s.length; i += n) most = Math.max(most, rms(s.subarray(i, i + n)) - crowd);
  return most;
}

export interface BassReport { lost: number; under: number; verdict: "gone" | "weak" | "fine" }
/** How much of the bass a phone line removes, and how far it then sits under the drums. The limits are rules of thumb. */
export async function bassOnPhone(bass: string, drums: string): Promise<BassReport> {
  const [full, kept, beat] = await Promise.all([samples(bass), samples(bass, PHONE), samples(drums, PHONE)]);
  const lost = rms(full) - rms(kept), under = rms(beat) - rms(kept);
  return { lost, under, verdict: lost > 15 || under > 15 ? "gone" : lost > 8 || under > 9 ? "weak" : "fine" };
}

// ---- placeholders: plain tones, so the call can be tested before the recordings exist ----
const tone = (expr: string, seconds: number, out: string) =>
  ffmpeg(["-f", "lavfi", "-i", `aevalsrc='${expr}':s=${RATE}:d=${seconds}`, "-c:a", "pcm_s16le", out]);
const note = (hz: string, every: number, fall: number) => `(sin(2*PI*t*${hz})+0.6*sin(4*PI*t*${hz})+0.4*sin(6*PI*t*${hz}))*exp(-${fall}*mod(t,${every}))`;
export const placeholder: Record<Stem | "murmur", (out: string, n?: number) => Promise<Buffer>> = {
  drums: (out) => tone("0.6*(random(0)*2-1)*exp(-18*mod(t,0.5))", PLACEHOLDER, out),
  bass: (out) => tone(`0.25*${note("(130+35*floor(mod(t,4)/2))", 0.5, 3)}`, PLACEHOLDER, out),
  melody: (out) => tone(`0.2*${note("(440+110*mod(floor(t),4))", 1, 2)}`, PLACEHOLDER, out),
  murmur: (out, n = 0) => tone(`0.2*sin(2*PI*t*${320 + n * 23})*(0.5+0.5*sin(2*PI*t*${(1.5 + (n % 7) * 0.4).toFixed(1)}))`, 3, out),
};

// ---- building ----
const each = async <T, R>(items: T[], f: (item: T, i: number) => Promise<R>, atOnce = 6) => {
  const out: R[] = []; let next = 0;
  await Promise.all(Array.from({ length: atOnce }, async () => { while (next < items.length) { const i = next++; out[i] = await f(items[i], i); } }));
  return out;
};

export interface Built { name: string; seconds: number; peak: number; level: number; placeholder: string[] }
export async function build(root = "assets/audio", say: (line: string) => void = console.log) {
  const raw = join(root, "raw"), built = join(root, "built"), preview = join(root, "preview");
  const work = mkdtempSync(join(tmpdir(), "one-line-build-"));
  const files = (dir: string) => (existsSync(dir) ? readdirSync(dir).filter((f) => !f.startsWith(".")).sort() : []);
  try {
    // Dad's three parts
    const stems = {} as Record<Stem, string>, stand: Record<string, string[]> = { noise: [], drums: [], bass: [], melody: [] };
    for (const s of STEMS) {
      const found = files(raw).filter((f) => f.replace(/\.[^.]+$/, "").toLowerCase() === s);
      if (found.length > 1) throw new Error(`Two files for ${s}: ${found.join(", ")}. Keep one.`);
      if (found.length) stems[s] = join(raw, found[0]);
      else { stems[s] = join(work, `${s}.wav`); stand[s] = [s]; await placeholder[s](stems[s]); }
    }
    const lengths = await Promise.all(STEMS.map(async (s) => (await samples(stems[s])).length / RATE));
    const real = STEMS.map((s, i) => ({ s, seconds: lengths[i] })).filter(({ s }) => !stand[s].length);
    const list = real.map(({ s, seconds }) => `${s} ${seconds.toFixed(2)}s`).join(", ");
    if (real.length > 1 && Math.max(...real.map((r) => r.seconds)) - Math.min(...real.map((r) => r.seconds)) > 0.1)
      throw new Error(`Dad's parts must be the same length, or they drift apart: ${list}.`);
    if (real.some((r) => r.seconds < MIN)) throw new Error(`Dad's parts must be at least ${MIN} seconds: ${list}.`);
    const seconds = Math.min(MAX, real[0]?.seconds ?? PLACEHOLDER);
    if (real[0]?.seconds > MAX + 0.1) say(`Note: the song is cut to its first ${MAX} seconds (${list}).`);

    // The 40 murmurs
    let voices = files(join(raw, "murmurs")).map((f) => join(raw, "murmurs", f));
    if (voices.length > MURMURS) { say(`Note: ${voices.length} murmurs found, using the first ${MURMURS}.`); voices = voices.slice(0, MURMURS); }
    if (voices.length < MURMURS) stand.noise = [`${MURMURS - voices.length} of ${MURMURS} murmurs`];
    for (let n = voices.length; n < MURMURS; n++) { const f = join(work, `murmur${n}.wav`); await placeholder.murmur(f, n); voices.push(f); }

    const mix = (n: number) => `${Array.from({ length: n }, (_, i) => `[${i}:a]aresample=${RATE},aformat=channel_layouts=mono[a${i}];`).join("")}${Array.from({ length: n }, (_, i) => `[a${i}]`).join("")}amix=inputs=${n}:normalize=0:duration=longest`;
    const end = (length: number, fade: number) => `atrim=0:${length},apad=whole_dur=${length},afade=t=out:st=${length - fade}:d=${fade - 0.1}:curve=qsin`;
    const finish = `highpass=f=100,aresample=${PHONE_RATE}`;

    const parts = STEMS.map((s) => stems[s]);
    const whole = join(work, "whole.wav");
    await ffmpeg([...parts.flatMap((f) => ["-i", f]), "-filter_complex", `${mix(3)}[out]`, "-map", "[out]", "-c:a", "pcm_f32le", whole]);
    const gain = LOUD.song - rms(await samples(whole, PHONE));
    // One gain for all three, so the song simply grows as the pieces join.
    const song = (n: number, length: number, fade: number, name: string) =>
      ffmpeg([...parts.slice(0, n).flatMap((f) => ["-i", f]), "-filter_complex", `${mix(n)},volume=${gain.toFixed(2)}dB,${finish},${LIMIT},${end(length, fade)}[out]`, "-map", "[out]", ...WAV, join(work, name)]);
    await Promise.all([song(1, PIECE, 0.6, "piece-1.wav"), song(2, PIECE, 0.6, "piece-2.wav"), song(3, seconds, 1.5, "song.wav")]);

    // Each murmur: no silence at the start, only the phone's own band, one level, looped, joining later and later but faster and faster.
    const ready = await each(voices, async (file, n) => {
      const level = rms(await samples(file, `silenceremove=start_periods=1:start_threshold=-45dB,${PHONE}`));
      if (level < -80) throw new Error(`${file} is silent.`);
      const start = ALL_IN * Math.sqrt(n / (MURMURS - 1)), out = join(work, `voice${n}.wav`);
      const trimmed = join(work, `trim${n}.wav`);
      await ffmpeg(["-i", file, "-af", `silenceremove=start_periods=1:start_threshold=-45dB,${PHONE},volume=${(-30 - level).toFixed(2)}dB`, "-ac", "1", "-ar", "16000", "-c:a", "pcm_f32le", trimmed]);
      await ffmpeg(["-stream_loop", "-1", "-i", trimmed, "-af", `afade=t=in:d=0.25,adelay=${Math.round(start * 1000)}:all=1`, "-t", String(NOISE), "-c:a", "pcm_f32le", out]);
      return out;
    });
    // More voices are louder, so turn them down as they join: it should feel fuller, not painful.
    const joined = `(1+${MURMURS - 1}*pow(min(t,${ALL_IN})/${ALL_IN},2))`;
    const crowd = join(work, "crowd.wav");
    await ffmpeg([...ready.flatMap((f) => ["-i", f]), "-filter_complex", `${ready.map((_, i) => `[${i}:a]`).join("")}amix=inputs=${MURMURS}:normalize=0,volume='pow(${joined},-0.3)':eval=frame[out]`, "-map", "[out]", "-c:a", "pcm_f32le", crowd]);
    const loudest = rms((await samples(crowd)).slice(ALL_IN * RATE));
    await ffmpeg(["-i", crowd, "-af", `volume=${(LOUD.noise - loudest).toFixed(2)}dB,aresample=${PHONE_RATE},${LIMIT},${end(NOISE, 0.35)}`, ...WAV, join(work, "noise.wav")]);

    // A soft tick, made here, so it is never a placeholder.
    await ffmpeg(["-f", "lavfi", "-i", `aevalsrc='0.22*sin(2*PI*900*t)*exp(-90*t)*min(1,t*500)':s=${RATE}:d=0.12`, "-af", `aresample=${PHONE_RATE},afade=t=out:st=0.08:d=0.03`, ...WAV, join(work, "click.wav")]);

    // Check, preview, and only then replace what is there.
    const waits: Record<string, string[]> = {
      noise: stand.noise, "piece-1": stand.drums, "piece-2": [...stand.drums, ...stand.bass], song: [...stand.drums, ...stand.bass, ...stand.melody], click: [],
    };
    mkdirSync(built, { recursive: true }); mkdirSync(preview, { recursive: true });
    const result: Built[] = [], problems: string[] = [], manifest: Manifest = {};
    for (const name of FILES) {
      const file = join(work, `${name}.wav`), s = await samples(file, "anull", PHONE_RATE);
      const r: Built = { name, seconds: s.length / PHONE_RATE, peak: peak(s), level: rms(s), placeholder: waits[name] };
      result.push(r);
      if (r.peak > CEILING) problems.push(`${name} has a peak of ${r.peak.toFixed(1)} dB, above ${CEILING}.`);
      if (rms(s.slice(-PHONE_RATE * 0.03)) > -50) problems.push(`${name} does not end in silence.`);
      const spike = name === "noise" ? loudestMoment(s, PHONE_RATE) : 0;
      if (spike > 6) problems.push(`noise has a moment ${spike.toFixed(1)} dB louder than the full crowd. One murmur probably has a knock or a shout in it.`);
      if (name === "song" && (r.seconds < MIN - 0.05 || r.seconds > MAX + 0.05)) problems.push(`song is ${r.seconds.toFixed(1)} seconds.`);
      manifest[name] = { digest: digest(readFileSync(file)), placeholder: waits[name] };
      // A phone line: narrow band, then the 8-bit code that phone calls use.
      const coded = join(work, `${name}.ulaw.wav`), heard = join(work, `${name}.phone.wav`);
      await ffmpeg(["-i", file, "-af", PHONE, "-ar", String(PHONE_RATE), "-ac", "1", "-c:a", "pcm_mulaw", coded]);
      await ffmpeg(["-i", coded, "-ar", "44100", "-c:a", "pcm_s16le", heard]);
    }
    if (problems.length) throw new Error(`Nothing was replaced:\n- ${problems.join("\n- ")}`);
    for (const name of FILES) {
      writeFileSync(join(built, `${name}.wav`), readFileSync(join(work, `${name}.wav`)));
      writeFileSync(join(preview, `${name}.phone.wav`), readFileSync(join(work, `${name}.phone.wav`)));
    }
    writeFileSync(join(work, "manifest.json"), JSON.stringify(manifest, null, 2));
    writeFileSync(join(built, "manifest.json"), readFileSync(join(work, "manifest.json")));
    return { files: result, bass: stand.bass.length || stand.drums.length ? null : await bassOnPhone(stems.bass, stems.drums) };
  } finally { rmSync(work, { recursive: true, force: true }); }
}

const BASS = {
  gone: "Dad's bass DISAPPEARS on a phone. Ask him for a version with more midrange: the same notes an octave up, or some light distortion.",
  weak: "Dad's bass is weak on a phone. Listen to piece-2.phone.wav: can you tell it from piece-1.phone.wav?",
  fine: "Dad's bass survives on a phone.",
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  if (process.argv.includes("--check")) {
    const wrong = audioProblems("assets/audio/built");
    console.log(wrong.length ? `Not ready to ship:\n- ${wrong.join("\n- ")}` : "Every clip is built from real recordings.");
    process.exitCode = wrong.length ? 1 : 0;
  } else {
    try {
      const { files, bass } = await build();
      for (const f of files) console.log(`${f.name.padEnd(8)} ${f.seconds.toFixed(1).padStart(5)}s  peak ${f.peak.toFixed(1)} dB  average ${f.level.toFixed(1)} dB${f.placeholder.length ? `  PLACEHOLDER: ${f.placeholder.join(", ")}` : ""}`);
      console.log(bass ? `\n${BASS[bass.verdict]} (The phone removes ${bass.lost.toFixed(0)} dB of it, and it ends up ${Math.abs(bass.under).toFixed(0)} dB ${bass.under > 0 ? "under" : "over"} the drums.)` : "\nI can judge dad's bass once his real drums and bass are in assets/audio/raw.");
      console.log("Listen to assets/audio/preview: that is roughly how a caller hears it.");
    } catch (e) { console.error((e as Error).message); process.exitCode = 1; }
  }
}
