import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { get } from "node:http";
import { accessToken, browserKeys, missingBrowserKeys, TOKEN_SECONDS, visitor } from "../src/call/browser.ts";
import { dial, HOST, sign, startServer, type Running } from "./helpers/harness.ts";

const ENV = { TWILIO_ACCOUNT_SID: "ACtest", TWILIO_API_KEY: "SKtest", TWILIO_API_SECRET: "not-a-real-secret", TWILIO_APP_SID: "APtest" };
const read = (jwt: string) => jwt.split(".").slice(0, 2).map((p) => JSON.parse(Buffer.from(p, "base64url").toString()));
let server: Running;
before(async () => { server = await startServer({ ...ENV, MAX_CALLS_PER_CALLER_PER_DAY: "1" }); });
after(() => server.stop());
const ask = (port: number, cookie = "") => fetch(`http://127.0.0.1:${port}/call-token`, { method: "POST", headers: cookie ? { cookie } : {} });

test("the token has the fields Twilio documents, and is signed with the API secret", () => {
  const jwt = accessToken(browserKeys(ENV)!, "visitor_1", 1_000_000), [header, payload] = read(jwt);
  assert.deepEqual(header, { typ: "JWT", alg: "HS256", cty: "twilio-fpa;v=1" });
  assert.match(payload.jti, /^SKtest-/);
  assert.deepEqual({ ...payload, jti: "" }, { jti: "", iss: "SKtest", sub: "ACtest", iat: 1000, exp: 1000 + TOKEN_SECONDS, grants: { identity: "visitor_1", voice: { outgoing: { application_sid: "APtest" } } } });
  const [h, p, signature] = jwt.split(".");
  assert.equal(signature, createHmac("sha256", "not-a-real-secret").update(`${h}.${p}`).digest("base64url"));
});

test("half-filled settings are noticed", () => {
  assert.deepEqual(missingBrowserKeys({}), []);
  assert.deepEqual(missingBrowserKeys(ENV), []);
  assert.deepEqual(missingBrowserKeys({ ...ENV, TWILIO_APP_SID: "" }), ["TWILIO_APP_SID"]);
  assert.equal(browserKeys({ ...ENV, TWILIO_APP_SID: "" }), null);
});

test("a made-up cookie is replaced, and a real one is kept", () => {
  const { id } = visitor(undefined);
  assert.equal(visitor(`a=1; visitor=${id}; b=2`).id, id);
  for (const bad of ["visitor=me", `visitor=${id}0`, "visitor=<script>"]) assert.match(visitor(bad).id, /^[0-9a-f]{32}$/);
});

test("without the settings, the page is told that browser calls are off", async () => {
  const plain = await startServer(Object.fromEntries(Object.keys(ENV).map((k) => [k, ""])));
  try {
    const res = await ask(plain.port);
    assert.deepEqual([res.status, await res.json()], [503, { reason: "not_set_up" }]);
  } finally { await plain.stop(); }
});

test("a browser is one caller: it is known when it comes back, and has the same daily limit as a phone", async () => {
  const first = await ask(server.port), cookie = first.headers.get("set-cookie")!;
  for (const flag of ["HttpOnly", "Secure", "SameSite=Strict"]) assert.ok(cookie.includes(flag), flag);
  assert.equal(first.headers.get("cache-control"), "no-store");
  const identity = read(((await first.json()) as any).token)[1].grants.identity;
  assert.match(identity, /^visitor_[0-9a-f]{32}$/);
  assert.equal(read(((await (await ask(server.port, cookie)).json()) as any).token)[1].grants.identity, identity);

  const params = { From: `client:${identity}` };
  const twiml = await fetch(`http://127.0.0.1:${server.port}/twiml`, { method: "POST", headers: { "x-twilio-signature": sign(`https://${HOST}/twiml`, params) }, body: new URLSearchParams(params) });
  assert.match(await twiml.text(), /<ConversationRelay/);
  const call = await dial(server.port, { sessionId: "VX-web", from: params.From });
  await call.until("her first line", (m) => m.type === "text");
  await call.hangUp();

  const again = await ask(server.port, cookie);
  assert.deepEqual([again.status, await again.json()], [429, { reason: "caller_limit" }]);
  assert.ok(!(JSON.stringify(server.state()) + server.output()).includes(identity.slice(8)), "the browser's id was saved or logged");
});

test("only a POST gets a token", async () => {
  assert.equal((await fetch(`http://127.0.0.1:${server.port}/call-token`)).status, 404);
});

test("a browser can name its call, so its page follows that call on the live screen", async () => {
  const open = await startServer({ ...ENV });
  const seen: any[] = [], code = "0123456789abcdef";
  const live = get(`http://127.0.0.1:${open.port}/live`, (res) => { res.setEncoding("utf8"); res.on("data", (d) => { for (const line of String(d).split("\n")) if (line.startsWith("data: ")) seen.push(JSON.parse(line.slice(6))); }); res.on("error", () => {}); });
  live.on("error", () => {});
  const twiml = async (params: Record<string, string>) => (await fetch(`http://127.0.0.1:${open.port}/twiml`, { method: "POST", headers: { "x-twilio-signature": sign(`https://${HOST}/twiml`, params) }, body: new URLSearchParams(params) })).text();
  const start = async (n: number, from: string, sent: string) => { const c = await dial(open.port, { sessionId: `VX-named-${n}`, from, customParameters: { code: sent } }); await c.until("her first line", (m) => m.type === "text"); return c; };
  try {
    assert.match(await twiml({ From: "client:visitor_1", code }), new RegExp(`<Parameter name="code" value="${code}"/></ConversationRelay>`));
    for (const params of [{ From: "client:visitor_1", code: `"/><Say>hi` }, { From: "+15550001", code }]) assert.doesNotMatch(await twiml(params as Record<string, string>), /<Parameter/);
    const calls = [await start(1, "client:visitor_1", code), await start(2, "client:visitor_2", code), await start(3, "+15550001", "fedcba9876543210"), await start(4, "client:visitor_3", "their name")];
    const codes = seen.filter((e) => e.type === "ring").map((e) => e.call);
    assert.equal(codes[0], code);
    assert.equal(new Set(codes).size, 4, "two calls shared a name");
    assert.ok(!codes.includes("fedcba9876543210") && !codes.includes("their name"));
    for (const c of calls) await c.hangUp();
  } finally { live.destroy(); await open.stop(); }
});
