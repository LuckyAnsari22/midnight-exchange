import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFileSync } from "node:fs";
import { arrange, BARS, isTape, story } from "./game/tape.ts";
import { WebSocketServer } from "ws";
import { config, productionProblems } from "./config.ts";
import { Store } from "./store/store.ts";
import { admit, BUSY_LINE, CLOSED_LINE, FAILED_LINE } from "./store/limits.ts";
import { hangup, relayTwiml, sayAndHangup } from "./call/twiml.ts";
import { accessToken, browserKeys, callCode, identityOf, visitor } from "./call/browser.ts";
import { validSignature, validRelaySignature } from "./call/signature.ts";
import { callsInProgress, expectCall, handleCall, handOverCalls, stopExpecting } from "./call/session.ts";
import { audioProblems, clipFile, clipLengths, digest } from "./call/clips.ts";
import { createStop } from "./stop.ts";
import { watch } from "./live/hub.ts";
import { LINES, SAFETY_LINES } from "./content.ts";
import { endingSummary, recordEnding, replySummary, TARGET_MS, ttftSummary } from "./metrics.ts";

const problems = productionProblems(process.env, SAFETY_LINES.filter((key) => !LINES[key].text), audioProblems(config.audioDir, true));
if (problems.length) {
  console.error(`Refusing to start in production:\n- ${problems.join("\n- ")}`);
  process.exit(1);
}

const missing = Object.entries(clipLengths()).filter(([, seconds]) => !seconds).map(([clip]) => clip);
if (missing.length) console.warn(`No clip for: ${missing.join(", ")}. She has a line for each.`);

/** The pages. Only these files are served, from web/. */
const PAGES: Record<string, string> = { "/": "call/index.html", "/board/": "board/index.html" };
for (const file of ["call/call.js", "call/flow.js", "board/board.js", "board/stage.js", "board/room.js", "board/palettes.js", "player/player.js", "player/cassette.js", "player/sound.js"]) PAGES[`/${file}`] = file;
const SDK = new URL("../node_modules/@twilio/voice-sdk/dist/twilio.min.js", import.meta.url);
const store = new Store();
const token = process.env.TWILIO_AUTH_TOKEN;
const browser = browserKeys(process.env);

/** Twilio's forms are a few kilobytes. Anyone can post here, so stop reading long before memory matters. */
const MAX_FORM = 64 * 1024;
const readForm = (req: IncomingMessage) =>
  new Promise<Record<string, string> | null>((res) => {
    let b = ""; req.on("data", (d) => { if (b.length > MAX_FORM) return; b += d; if (b.length > MAX_FORM) res(null); });
    req.on("end", () => res(Object.fromEntries(new URLSearchParams(b))));
    req.on("error", () => res(null));
  });
const tooBig = (res: ServerResponse) => { res.statusCode = 413; res.setHeader("connection", "close"); res.end(); };

const signed = (req: IncomingMessage, params: Record<string, string>) =>
  validSignature(token, `https://${config.publicHost}${req.url}`, params, req.headers["x-twilio-signature"] as string | undefined);

const xml = (res: ServerResponse, body: string) => { res.setHeader("content-type", "text/xml"); res.end(body); };

const leaving = createStop({ inProgress: callsInProgress, handOver: handOverCalls, seconds: config.drainSeconds, exit: () => process.exit(0) });
for (const signal of ["SIGTERM", "SIGINT"] as const) process.on(signal, () => { console.log("stopping"); void leaving.stop(); });
/** While we are stopping, the line counts as full. */
const busy = (callSid?: string) => (leaving.stopping() ? Infinity : callsInProgress(callSid));

const http = createServer(async (req, res) => {
  const path = (req.url ?? "").split("?")[0];
  if (path === "/health") {
    const problems = [...(leaving.stopping() ? ["stopping"] : []), ...(store.canSave() ? [] : ["saved data can't be written"])];
    res.statusCode = problems.length ? 503 : 200;
    res.setHeader("content-type", "application/json"); res.setHeader("cache-control", "no-store");
    res.end(JSON.stringify({ ok: !problems.length, calls: callsInProgress(), problems })); return;
  }
  if (path === "/metrics") { res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ target_ms: TARGET_MS, reply_ms: replySummary(), claude_first_word_ms: ttftSummary(), endings: endingSummary() })); return; }

  if (path === "/live") { watch(res); return; }
  if (path === "/board") { res.statusCode = 301; res.setHeader("location", "/board/"); res.end(); return; }
  // A tape's id is the whole tape, so there is nothing to look up and nothing about the caller to leak.
  const [, id, data] = /^\/tape\/([^/.]*)(\.json)?$/.exec(path) ?? [];
  if (isTape(id) && data) { res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ tape: id, bars: BARS, ...arrange(id), story: story(id) })); return; }
  if (path === "/sdk/twilio.min.js") { // Twilio's Voice JavaScript SDK, as published
    res.setHeader("content-type", "text/javascript; charset=utf-8"); res.setHeader("cache-control", "max-age=3600"); res.end(readFileSync(SDK)); return;
  }
  if (path === "/call-info") { res.setHeader("content-type", "application/json"); res.setHeader("cache-control", "no-cache"); res.end(JSON.stringify({ browser: Boolean(browser), phone: config.phone })); return; }
  const page = isTape(id) ? "player/index.html" : Object.hasOwn(PAGES, path) && PAGES[path];
  if (page) {
    res.setHeader("content-type", `${page.endsWith(".js") ? "text/javascript" : "text/html"}; charset=utf-8`); res.setHeader("cache-control", "no-cache");
    res.end(readFileSync(new URL(`../web/${page}`, import.meta.url))); return;
  }
  if (path.startsWith("/audio/")) {
    const clip = clipFile(path);
    if (clip) {
      // Twilio keeps its own copy, and asks with this tag whether the file has changed.
      const tag = `"${digest(clip)}"`;
      res.setHeader("etag", tag); res.setHeader("cache-control", "no-cache");
      if (req.headers["if-none-match"] === tag) { res.statusCode = 304; res.end(); return; }
      res.setHeader("content-type", "audio/wav"); res.setHeader("content-length", clip.length);
      res.end(clip); return;
    }
  }

  if (path === "/twiml" && req.method === "POST") {
    const params = await readForm(req);
    if (!params) { tooBig(res); return; }
    if (!signed(req, params)) { res.statusCode = 403; res.end("bad signature"); return; }
    const caller = store.caller(params.From ?? "unknown");
    const verdict = admit(store, caller.id, busy(params.CallSid));
    if (verdict.ok) expectCall(params.CallSid);
    xml(res, verdict.ok ? relayTwiml(callCode(params.From, params.code)) : sayAndHangup(verdict.reason === "busy" ? BUSY_LINE : CLOSED_LINE));
    return;
  }
  if (path === "/call-token" && req.method === "POST") {
    const reply = (status: number, body: object) => { res.statusCode = status; res.setHeader("content-type", "application/json"); res.setHeader("cache-control", "no-store"); res.end(JSON.stringify(body)); };
    if (!browser) { reply(503, { reason: "not_set_up" }); return; }
    const { id: who, cookie } = visitor(req.headers.cookie), identity = identityOf(who);
    res.setHeader("set-cookie", cookie);
    // The same checks run again on /twiml. Asking here lets the page say so before it rings.
    const verdict = admit(store, store.idOf(`client:${identity}`), busy());
    if (verdict.ok) reply(200, { token: accessToken(browser, identity) }); else reply(429, { reason: verdict.reason });
    return;
  }
  if (path === "/ended" && req.method === "POST") {
    const params = await readForm(req);
    if (!params) { tooBig(res); return; }
    if (!signed(req, params)) { res.statusCode = 403; res.end("bad signature"); return; }
    stopExpecting(params.CallSid);
    recordEnding(params.SessionStatus, params.ErrorCode);
    const failed = params.SessionStatus === "failed";
    if (failed) console.error("call failed:", /^\d{1,6}$/.test(params.ErrorCode ?? "") ? params.ErrorCode : "no code"); // never Twilio's text
    xml(res, failed ? sayAndHangup(FAILED_LINE) : hangup());
    return;
  }
  res.statusCode = 404; res.end();
});

const wss = new WebSocketServer({ noServer: true });
http.on("upgrade", (req, socket, head) => {
  const refuse = (status: string) => socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
  socket.on("error", () => socket.destroy());
  const url = req.url ?? "";
  if (url.split("?")[0] !== "/relay") return refuse("404 Not Found");
  if (!validRelaySignature(token, config.publicHost, url, req.headers["x-twilio-signature"] as string | undefined)) return refuse("403 Forbidden");
  wss.handleUpgrade(req, socket, head, (ws) => handleCall(ws, store));
});

http.listen(config.port, () => console.log(`One Line at a Time listening on :${config.port}`));
