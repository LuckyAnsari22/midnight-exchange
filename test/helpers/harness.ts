// Runs the real server in a child process against a fake Claude, and plays Twilio's side of a call.
import { spawn } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { readFileSync, rmSync } from "node:fs";
import { createServer, get, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WebSocket } from "ws";

export const TOKEN = "test-token";
export const HOST = "calls.example";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const listen = (s: Server) => new Promise<number>((r) => s.listen(0, "127.0.0.1", () => r((s.address() as AddressInfo).port)));
export const sign = (url: string, params: Record<string, string> = {}) =>
  createHmac("sha1", TOKEN).update(url + Object.keys(params).sort().map((k) => k + params[k]).join("")).digest("base64");

type Block = { type: string; text?: string; id?: string; tool_use_id?: string };
type Message = { role: string; content: string | Block[] };
export type Fake = { url: string; requests: Message[][]; judged: Message[][]; close: () => void };

const blocks = (m: Message): Block[] => (typeof m.content === "string" ? [{ type: "text", text: m.content }] : m.content);
export const textOf = (m: Message) => blocks(m).map((b) => b.text ?? "").join("");

/** Says "One two three." SLOW spreads it over time, STUCK never answers, TOOL always asks for a tool, FAIL returns an error.
 * Asked about distress it says NO, unless the caller hints that they wouldn't be missed. */
export async function fakeClaude(): Promise<Fake> {
  const requests: Message[][] = [], judged: Message[][] = [];
  const server = createServer((req, res) => {
    let body = ""; req.on("data", (d) => (body += d));
    req.on("end", async () => {
      const q = JSON.parse(body) as { stream?: boolean; system?: string; messages: Message[] };
      const judging = String(q.system ?? "").includes("You watch over a phone call");
      (judging ? judged : requests).push(q.messages);
      const said = [...q.messages].reverse().filter((m) => m.role === "user").map(textOf).find((t) => t.trim() && !t.startsWith("*")) ?? "";
      const usage = { input_tokens: 1, output_tokens: 1 };
      const base = { id: "m", type: "message", role: "assistant", model: "fake", usage };
      if (!q.stream) { res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ ...base, content: [{ type: "text", text: "ok" }], stop_reason: "end_turn" })); return; }
      if (said.includes("FAIL")) { res.statusCode = 400; res.end("{}"); return; }
      if (said.includes("STUCK") && !judging) return;
      const send = (e: { type: string } & Record<string, unknown>) => res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
      res.setHeader("content-type", "text/event-stream");
      send({ type: "message_start", message: { ...base, content: [], stop_reason: null } });
      send({ type: "content_block_start", index: 0, content_block: { type: "text", text: "" } });
      for (const text of judging ? [/make a difference if I/.test(said) ? "YES" : "NO"] : ["One ", "two ", "three."]) {
        send({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text } });
        if (said.includes("SLOW")) await sleep(300);
      }
      send({ type: "content_block_stop", index: 0 });
      const tool = said.includes("TOOL");
      if (tool) {
        send({ type: "content_block_start", index: 1, content_block: { type: "tool_use", id: `t${requests.length}`, name: "note_name", input: {} } });
        send({ type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: '{"name":"Sam"}' } });
        send({ type: "content_block_stop", index: 1 });
      }
      send({ type: "message_delta", delta: { stop_reason: tool ? "tool_use" : "end_turn", stop_sequence: null }, usage });
      send({ type: "message_stop" });
      res.end();
    });
  });
  const port = await listen(server);
  return { url: `http://127.0.0.1:${port}`, requests, judged, close: () => { server.closeAllConnections(); server.close(); } };
}

/** Tool results whose tool call is missing from the message before. Claude's API rejects these. */
export function orphanedToolResults(messages: Message[]): string[] {
  return messages.flatMap((m, i) => {
    const calls = i ? blocks(messages[i - 1]).filter((b) => b.type === "tool_use").map((b) => b.id) : [];
    return blocks(m).filter((b) => b.type === "tool_result" && !calls.includes(b.tool_use_id)).map((b) => b.tool_use_id!);
  });
}

async function freePort() {
  const s = createServer(); const port = await listen(s);
  await new Promise((r) => s.close(r)); return port;
}

export async function startServer(env: Record<string, string> = {}) {
  const port = await freePort();
  const dataFile = join(tmpdir(), `one-line-${randomUUID()}.json`);
  const child = spawn(process.execPath, ["--import", "tsx", "src/server.ts"], {
    env: { ...process.env, PORT: String(port), PUBLIC_HOST: HOST, DATA_FILE: dataFile, AUDIO_DIR: join(tmpdir(), "one-line-no-clips"), ANTHROPIC_API_KEY: "fake", TWILIO_AUTH_TOKEN: TOKEN, CALLER_HASH_SALT: "test-salt", NODE_ENV: "test", ...env },
  });
  let output = ""; child.stdout.on("data", (d) => (output += d)); child.stderr.on("data", (d) => (output += d));
  const exited = new Promise<number | null>((r) => child.on("exit", r));
  const deadline = Date.now() + 15000;
  while (!output.includes("listening") && child.exitCode === null && Date.now() < deadline) await sleep(20);
  const started = output.includes("listening");
  return {
    port, started, exitCode: () => child.exitCode, output: () => output,
    state: () => JSON.parse(readFileSync(dataFile, "utf8")),
    stop: async () => { child.kill(); await exited; for (const f of [dataFile, `${dataFile}.good`]) rmSync(f, { force: true }); },
  };
}
export type Running = Awaited<ReturnType<typeof startServer>>;

/** Listen to /live as a screen does. Ready once we are listening, because the server never repeats an event. */
export async function watchLive(port: number) {
  const events: any[] = []; let buffer = "";
  const req = get(`http://127.0.0.1:${port}/live`);
  const res = await new Promise<IncomingMessage>((ok, no) => { req.once("response", ok); req.once("error", no); });
  req.on("error", () => {}); res.on("error", () => {});
  res.setEncoding("utf8");
  await new Promise<void>((ready) => res.on("data", (d) => {
    buffer += d; const whole = buffer.split("\n\n"); buffer = whole.pop()!; // an event can arrive in pieces
    for (const e of whole) if (e.startsWith("data: ")) events.push(JSON.parse(e.slice(6)));
    ready(); // the server's first line says we are connected
  }));
  /** Every event of one type, once there are at least `n`. */
  const wait = async (type: string, n: number, ms = 5000) => {
    for (const end = Date.now() + ms; ; await sleep(5)) {
      const found = events.filter((e) => e.type === type);
      if (found.length >= n) return found;
      if (Date.now() > end) throw new Error(`saw ${found.length} of ${n} "${type}" events`);
    }
  };
  return { events, wait, close: () => req.destroy() };
}

type Relay = { type?: string; token?: string; last?: boolean };
export async function dial(port: number, setup: object = {}, signature: string | null = sign(`wss://${HOST}/relay`)) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/relay`, { headers: signature ? { "x-twilio-signature": signature } : {} });
  const got: Relay[] = []; let seen = 0;
  ws.on("message", (m) => got.push(JSON.parse(String(m))));
  await new Promise((res, rej) => { ws.on("open", res); ws.on("error", rej); });
  const send = (m: object) => ws.send(JSON.stringify(m));
  /** Wait for a new message that matches, and mark everything so far as seen. */
  const until = async (what: string, match: (m: Relay) => boolean, ms = 5000) => {
    for (const end = Date.now() + ms; ; await sleep(5)) {
      const i = got.findIndex((m, n) => n >= seen && match(m));
      if (i >= 0) { seen = i + 1; return got[i]; }
      if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    }
  };
  send({ type: "setup", sessionId: "VX1", callSid: "CA1", from: "+15550001", connectionType: "initial", customParameters: {}, ...setup });
  return {
    ws, got, send, until,
    say: (voicePrompt: string) => send({ type: "prompt", voicePrompt, last: true }),
    /** Twilio says her voice started, then stopped: the caller has heard it all. */
    heard: () => { for (const value of ["on", "off"]) send({ type: "info", name: "agentSpeaking", value }); },
    reply: () => until("the end of a reply", (m) => m.last === true),
    hangUp: async (code = 1000) => { const closed = new Promise((r) => ws.on("close", r)); ws.close(code); await closed; await sleep(100); },
    drop: async () => { const closed = new Promise((r) => ws.on("close", r)); ws.terminate(); await closed; await sleep(100); },
  };
}
