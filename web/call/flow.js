// What the page shows during a call. Pure, so tests can run it: no browser, no Twilio.
export const START = { phase: "idle", lit: 40, pieces: [], song: false, tape: null, why: null, news: null };
const FROM_CALL = ["ringing", "talking"];

/** Events: press, connecting, answered, hungup, problem, and `live` for our server's screen events. */
export function step(s, e) {
  if (e.type === "press") return { ...START, phase: "starting" };
  if (e.type === "connecting") return s.phase === "starting" ? { ...s, phase: "ringing" } : s;
  if (e.type === "answered") return FROM_CALL.includes(s.phase) ? { ...s, phase: "talking" } : s;
  if (e.type === "hungup") return FROM_CALL.includes(s.phase) ? { ...s, phase: "ended" } : s;
  if (e.type === "problem") return s.phase === "ended" ? s : { ...s, phase: "problem", why: Object.hasOwn(PROBLEMS, e.why) ? e.why : "call" };
  if (e.type === "live" && FROM_CALL.includes(s.phase)) {
    const { event } = e;
    if (event.type === "lamps") return { ...s, lit: event.lit, news: event.lit === 40 ? "noise" : event.lit > 1 ? "drift" : s.news === "drift" ? "back" : "reached" };
    if (event.type === "piece") return { ...s, pieces: [...new Set([...s.pieces, event.piece])], news: event.piece };
    if (event.type === "song") return { ...s, song: true, news: "song" };
    if (event.type === "tape") return { ...s, tape: event.tape };
    if (event.type === "remember") return { ...s, news: "remember" };
  }
  return s;
}

const PROBLEMS = {
  mic: "Your browser didn't give this page your microphone. Allow it in the address bar, then try again.",
  no_mic: "No microphone was found. Plug one in, or call from a phone.",
  not_set_up: "Calling from this page isn't set up yet.",
  caller_limit: "That's all the calls for today from this browser. Please call again tomorrow.",
  global_budget: "The line is resting for today. Please call again tomorrow.",
  busy: "The line is busy. Please try again in a few minutes.",
  offline: "This page couldn't reach the server. Check your connection, then try again.",
  call: "The call didn't go through. That's on our side, not yours. Please try again.",
};
const NEWS = {
  noise: "Her head is full of noise. Say anything, and it stops.",
  reached: "It's quiet. You reached her.",
  drift: "Her mind is wandering. Say something to bring her back.",
  back: "She's back.",
  drums: "The drums are back.", bass: "The bass is back.", melody: "The melody is back.",
  song: "That's the whole song.",
  remember: "She's asking you something from earlier.",
};

/** The button and the line under it. */
export function words(s) {
  if (s.phase === "starting") return { button: "Getting the line", busy: true, status: "Your browser may ask to use your microphone." };
  if (s.phase === "ringing") return { button: "Hang up", busy: false, status: "Ringing." };
  if (s.phase === "talking") return { button: "Hang up", busy: false, status: NEWS[s.news] ?? "You're connected." };
  if (s.phase === "ended") return { button: "Call her again", busy: false, status: s.tape ? "You left with your own version of the song." : "The call has ended." };
  if (s.phase === "problem") return { button: "Try again", busy: false, status: PROBLEMS[s.why] };
  return { button: "Call her", busy: false, status: `${IDEA} It takes about four minutes. Headphones help.` };
}

/** The idea, for someone who has just arrived. */
export const IDEA = "Her mind is too loud to hear you. Say anything, and the noise stops. Then help her find a song she has lost.";

const NAMES = { drums: "drums", bass: "bass", melody: "melody" };
/** The picture in words, for people who can't see it. */
export function picture(s) {
  const lamps = s.lit === 40 ? "All 40 lamps on the wall are lit." : s.lit === 1 ? "One lamp is lit." : `${s.lit} lamps are lit.`;
  const bars = s.pieces.length ? ` Sound bars filled: ${s.pieces.map((p) => NAMES[p]).join(", ")}.` : "";
  return `A room at night. Someone sits on the floor holding an old phone. ${lamps}${bars}`;
}
