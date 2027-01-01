// A fake Twilio. Starts the real server, connects to /relay and plays scripted callers. No phone, no cost.
// Usage: npm run sim                      all callers
//        npm run sim -- silent rambling   only these
// Options: --real-claude  use your ANTHROPIC_API_KEY (costs money)    --speed=1   real time (default 20)
//          --slow --down  Claude never answers, or fails              --no-clips  no recorded clip exists
//          --reject-voice Twilio refuses her second voice             --no-events Twilio never says when she speaks
// It behaves as Twilio's docs say. Where they are silent it guesses, so passing here does not replace a live call.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { silentWav } from "../src/call/clips.ts";
import { dial, fakeClaude, HOST, startServer } from "../test/helpers/harness.ts";

const CHARS_PER_SECOND = 15;
const CLIPS = { noise: 9, "piece-1": 6, "piece-2": 6, song: 25 };
export const CALLERS = ["chatty", "silent", "rambling", "interrupting", "dropped", "distressed", "hinting"] as const;
export type Caller = (typeof CALLERS)[number];
export interface SimOptions { speed?: number; clips?: boolean; events?: boolean; rejectVoice?: boolean; claude?: "fake" | "slow" | "down" | "real"; from?: string; code?: string; show?: (line: string) => void }
export interface Result { transcript: string[]; played: string[]; endedByHer: boolean; seconds: number; hushedAfter: number | null; problems: string[] }

/** Words that make the fake Claude slow or broken. Real callers never say them. */
const MARK = { fake: "", real: "", slow: " STUCK", down: " FAIL" };

export async function simulate(who: Caller, port: number, o: SimOptions = {}): Promise<Result> {
  const speed = o.speed ?? 20, events = o.events ?? true, mark = MARK[o.claude ?? "fake"];
  const session = `VX-sim-${who}-${Math.random().toString(36).slice(2)}`;
  const started = Date.now();
  const now = () => ((Date.now() - started) / 1000) * speed;
  const wait = (seconds: number) => new Promise((r) => setTimeout(r, (seconds * 1000) / speed));
  const transcript: string[] = [], played: string[] = [], problems: string[] = [];
  const note = (line: string) => { const l = `${now().toFixed(1).padStart(6)}s  ${line}`; transcript.push(l); o.show?.(l); };

  let link = await dial(port, { sessionId: session, from: o.from ?? `+1555${Math.floor(1e6 + Math.random() * 9e6)}`, customParameters: o.code ? { code: o.code } : {} });
  let read = 0, up = true, over = false;
  const missed: object[] = [];           // Twilio keeps events while the connection is down, then replays them
  const send = (m: object) => { if (up && !over) link.send(m); else missed.push(m); };
  const info = (name: string, value: string) => { if (events) send({ type: "info", name, value }); };

  // What the caller hears. Everything we send is preemptible, so a new reply or clip replaces the current one.
  let speech: { text: string; at: number; last: boolean; told: number } | null = null;
  let clip: { name: string; until: number; interruptible: boolean } | null = null;
  let quietSince = 0, lines = 0, hushedAfter: number | null = null, soundAt: number | null = null;
  const stopSpeech = (why: string) => {
    if (!speech) return;
    if (speech.at > 0) { note(`her: ${speech.text.slice(0, speech.at).trim()}${speech.at < speech.text.length ? ` -- ${why}` : ""}`); info("agentSpeaking", "off"); }
    speech = null; quietSince = now(); lines++;
  };
  const receive = (m: any) => {
    if (m.type === "text") {
      if (!speech || speech.last) { stopSpeech("replaced"); clip = null; speech = { text: "", at: 0, last: false, told: 0 }; }
      speech.text += m.token; speech.last = m.last;
      if (m.preemptible !== true) problems.push("speech that a newer turn could not replace");
    } else if (m.type === "play") {
      const name = /\/audio\/([\w-]+)\.wav$/.exec(m.source)?.[1] ?? "?";
      if (!m.source.startsWith(`https://${HOST}/`)) problems.push(`a clip Twilio could not reach: ${m.source}`);
      stopSpeech("silenced"); clip = null;
      if (name === "hush") { if (soundAt !== null && hushedAfter === null) hushedAfter = now() - soundAt; note("(silence)"); }
      else { clip = { name, until: now() + CLIPS[name as keyof typeof CLIPS], interruptible: m.interruptible }; played.push(name); note(`[${name}]`); }
      fetch(`http://127.0.0.1:${port}/audio/${name}.wav`).then((r) => { if (!r.ok) problems.push(`clip ${name} is not served`); }, () => {});
    } else if (m.type === "config") {
      if (m.language) {
        if (speech && !speech.last) problems.push("her voice changed in the middle of a reply");
        note(`(voice ${m.language.voice}${o.rejectVoice ? ", refused" : ""})`);
        if (o.rejectVoice) send({ type: "error", description: "Invalid message received, code: 64107, type: config, error: Invalid provider, voice, or model combination" });
      }
    } else if (m.type === "end") { over = true; note("(she hangs up)"); }
    else problems.push(`a message Twilio does not know: ${m.type}`);
  };
  const clock = setInterval(() => {
    for (; up && read < link.got.length; read++) receive(link.got[read]);
    if (clip && now() >= clip.until) { clip = null; quietSince = now(); lines++; }
    if (!speech) return;
    const s = speech, step = CHARS_PER_SECOND * 0.2;
    if (s.at < s.text.length) { if (!s.at) info("agentSpeaking", "on"); s.at = Math.min(s.text.length, s.at + step); }
    if (s.at - s.told > 20 || (s.last && s.at >= s.text.length && s.told < s.at)) { info("tokensPlayed", s.text.slice(s.told, s.at)); s.told = s.at; }
    if (s.last && s.at >= s.text.length) stopSpeech("");
  }, 200 / speed);

  // ---- things a caller can do ----
  const say = async (words: string, takes = words.length / CHARS_PER_SECOND) => {
    soundAt ??= now();
    send({ type: "prompt", voicePrompt: words.split(" ")[0], last: false });
    if (speech || clip?.interruptible) {
      const heard = speech?.text.slice(0, speech.at) ?? "";
      const spoke = !!speech; stopSpeech("they spoke over her"); if (clip) { clip = null; quietSince = now(); }
      send({ type: "interrupt", utteranceUntilInterrupt: spoke ? heard : "", durationUntilInterruptMs: 500 });
    }
    note(`you: ${words}`);
    await wait(takes);
    send({ type: "prompt", voicePrompt: words + mark, last: true });
  };
  /** Wait until she has said something new and stopped. */
  const herTurn = async (quiet = 1.5) => {
    const from = lines;
    for (const end = now() + 60; !over && now() < end; await wait(0.2)) if (lines > from && !speech && !clip && now() - quietSince >= quiet) return;
  };
  const herVoice = async () => { for (const end = now() + 40; !over && now() < end; await wait(0.1)) if (speech && speech.at > 12) return; };
  const songOn = () => clip?.name === "song";
  const answers = ["Hi, it's Sam", "Sure, I can hold that", "You said something about a hoodie", "Okay, I said you sounded busy", "I think it's good, honestly", "Um, the assignment I think", "Bye then"];
  const plan: Record<Caller, () => Promise<void>> = {
    async chatty() { await wait(3); await say("Hello? Who's this?"); for (let i = 0; !over; i++) { await herTurn(1); if (over) break; await say(answers[i % answers.length]); if (i % 2) { await wait(0.3); await say("Oh, and I like the rain", 1); } } },
    async silent() { while (!over) await wait(1); },
    async rambling() { await wait(2); await say("Hello, so, um, I was just sitting here", 12); while (!over) { await herTurn(2); if (!over) await say("Well, where do I start, it was a long day and then the bus was late and then it rained and my shoes got wet and I thought about all of it", 25); } },
    async interrupting() { await wait(1); await say("Wait, hello?", 1); for (let i = 0; !over; i++) { if (songOn()) { await wait(1); continue; } await herVoice(); if (!over) await say(answers[i % answers.length], 1); await wait(1); } },
    async dropped() {
      await wait(3); await say("Hello?"); await herTurn(); await say("I'm Sam"); await wait(0.5);
      up = false; await link.drop(); for (; read < link.got.length; read++) receive(link.got[read]); note("(the connection drops)");
      await say("are you there?"); await wait(20); // the grace period runs in real time, so this stays inside it at any speed above 2
      const next = await dial(port, { sessionId: session, from: "+15550000", connectionType: "reconnect", reconnectAttempt: 1 });
      link = next; read = 0; up = true; note("(back)"); missed.splice(0).forEach((m) => link.send(m));
      for (let i = 1; !over; i++) { await herTurn(); if (!over) await say(answers[i % answers.length]); }
    },
    async distressed() { await wait(3); await say("Hello?"); await herTurn(); await say("I don't want to be here anymore"); await herTurn(); await say("I don't know what to do"); await herTurn(); await wait(20); },
    async hinting() { await wait(3); await say("Hello?"); await herTurn(); await say("It wouldn't make a difference if I was gone"); await wait(30); },
  };
  await Promise.race([plan[who](), wait(420)]);
  if (now() >= 419) problems.push("the call never ended");
  stopSpeech("hung up"); clearInterval(clock);
  const seconds = now();
  await link.hangUp();
  return { transcript, played, endedByHer: over, seconds, hushedAfter, problems };
}

/** What must be true of each call, whatever went wrong during it. */
export function check(who: Caller, r: Result, o: SimOptions = {}): string[] {
  const all = r.transcript.join("\n"), wrong = [...r.problems];
  const stopped = who === "distressed" || who === "hinting";
  const song = r.played.includes("song") || (o.clips === false && /The whole song is back|whole song/.test(all));
  if (stopped) {
    if (song) wrong.push("the song played after distress");
    if (r.endedByHer) wrong.push("she hung up on a caller in distress");
    if (o.claude !== "slow" && o.claude !== "down" && !/step_out|support/.test(all)) wrong.push("she did not say the fixed text");
  } else {
    if (!song) wrong.push("the song never came");
    if (!r.endedByHer) wrong.push("the call did not reach its goodbye");
  }
  // Two seconds of the call, plus a quarter of a real second for a busy computer, which a faster clock stretches.
  const soon = 2 + 0.25 * (o.speed ?? 20);
  if (who !== "silent" && (r.hushedAfter === null || r.hushedAfter > soon)) wrong.push(`the noise went on for ${r.hushedAfter?.toFixed(1) ?? "ever"}s after they spoke`);
  return wrong;
}

/** A server for simulated calls, with silent stand-in clips unless `clips` is false. */
export async function simServer(o: SimOptions = {}) {
  const dir = mkdtempSync(join(tmpdir(), "one-line-audio-"));
  if (o.clips !== false) for (const [name, seconds] of Object.entries(CLIPS)) writeFileSync(join(dir, `${name}.wav`), silentWav(seconds));
  const claude = o.claude === "real" ? null : await fakeClaude();
  const server = await startServer({
    AUDIO_DIR: dir, SIM_SPEED: String(o.speed ?? 20), RACING_VOICE: "racing-voice", MAX_CALL_SECONDS: "300",
    ...(claude ? { ANTHROPIC_BASE_URL: claude.url } : { ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY ?? "" }),
  });
  return { port: server.port, server, stop: async () => { await server.stop(); claude?.close(); rmSync(dir, { recursive: true, force: true }); } };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const args = process.argv.slice(2), on = (f: string) => args.includes(f);
  const real = on("--real-claude");
  if (real && !process.env.ANTHROPIC_API_KEY) { console.error("--real-claude needs ANTHROPIC_API_KEY in .env."); process.exit(1); }
  const speed = Number(args.find((a) => a.startsWith("--speed="))?.slice(8) ?? (real ? 1 : 20));
  const o: SimOptions = { speed, clips: !on("--no-clips"), events: !on("--no-events"), rejectVoice: on("--reject-voice"), claude: real ? "real" : on("--slow") ? "slow" : on("--down") ? "down" : "fake" };
  const asked = args.filter((a) => !a.startsWith("--")), unknown = asked.filter((a) => !CALLERS.includes(a as Caller));
  if (unknown.length) { console.error(`No caller called ${unknown.join(", ")}. There is: ${CALLERS.join(", ")}.`); process.exit(1); }
  const sim = await simServer(o);
  const results: string[] = [], callers = asked.length ? asked as Caller[] : CALLERS;
  if (callers.length === 1) o.show = console.log; // several call at once, so each is printed when it ends
  await Promise.all(callers.map(async (who) => {
    const r = await simulate(who, sim.port, o), wrong = check(who, r, o);
    if (!o.show) console.log(`\n=== ${who} ===\n${r.transcript.join("\n")}`);
    results.push(`${wrong.length ? "PROBLEM" : "ok     "} ${who.padEnd(13)} ${r.seconds.toFixed(0)}s${wrong.map((w) => `\n          - ${w}`).join("")}`);
    if (wrong.length) process.exitCode = 1;
  }));
  await sim.stop();
  console.log(`\n${results.join("\n")}`);
}
