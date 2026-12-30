// PLACEHOLDER sounds, made in the browser, until the real drums, bass and melody are recorded.
// Swap `HITS` for the recordings when they come. The timing around them can stay.
const BEAT = 60 / 112;
export const BAR_SECONDS = BEAT * 4;

const note = (n) => 440 * 2 ** ((n - 69) / 12);
const ROOTS = [45, 41, 48, 43];                     // one a bar, then again
const TUNE = [[[0, 76], [1.5, 74], [2, 72]], [[0, 69], [1, 72], [2.5, 74]], [[0, 76], [1, 79], [2, 76]], [[0, 74], [2, 71]]];

function voice(ctx, out, { at, type, from, to = from, length, loud }) {
  const osc = new OscillatorNode(ctx, { type, frequency: from }), env = new GainNode(ctx, { gain: 0 });
  osc.frequency.setValueAtTime(from, at); osc.frequency.exponentialRampToValueAtTime(to, at + length); // without the first, the slide starts now, not at `at`
  env.gain.setValueAtTime(0, at); env.gain.linearRampToValueAtTime(loud, at + 0.008); env.gain.exponentialRampToValueAtTime(0.001, at + length);
  osc.connect(env).connect(out); osc.start(at); osc.stop(at + length + 0.02);
}
function hiss(ctx, out, noise, at, length, loud, above) {
  const src = new AudioBufferSourceNode(ctx, { buffer: noise }), env = new GainNode(ctx, { gain: loud });
  env.gain.setValueAtTime(loud, at); env.gain.exponentialRampToValueAtTime(0.001, at + length);
  src.connect(new BiquadFilterNode(ctx, { type: "highpass", frequency: above })).connect(env).connect(out); src.start(at); src.stop(at + length);
}
const HITS = {
  drums(ctx, out, noise, at) {
    for (const b of [0, 2]) voice(ctx, out, { at: at + b * BEAT, type: "sine", from: 130, to: 45, length: 0.22, loud: 0.8 });
    for (const b of [1, 3]) hiss(ctx, out, noise, at + b * BEAT, 0.14, 0.3, 1500);
    for (let b = 0; b < 8; b++) hiss(ctx, out, noise, at + (b * BEAT) / 2, 0.04, 0.1, 7000);
  },
  bass(ctx, out, noise, at, bar) {
    for (const [b, up] of [[0, 0], [1.5, 0], [2, 7], [3, 12]]) voice(ctx, out, { at: at + b * BEAT, type: "triangle", from: note(ROOTS[bar % 4] + up), length: 0.42, loud: 0.42 });
  },
  melody(ctx, out, noise, at, bar) {
    for (const [b, n] of TUNE[bar % 4]) voice(ctx, out, { at: at + b * BEAT, type: "square", from: note(n), length: 0.6, loud: 0.1 });
  },
};

/** Schedules the whole tape. Returns the context's start time. */
export function schedule(ctx, tape, at = ctx.currentTime + 0.1) {
  const noise = new AudioBuffer({ length: ctx.sampleRate / 2, sampleRate: ctx.sampleRate }), data = noise.getChannelData(0);
  for (let i = 0, s = 1; i < data.length; i++) { s = (s * 16807) % 2147483647; data[i] = (s / 2147483647) * 2 - 1; }
  const master = new DynamicsCompressorNode(ctx); master.connect(ctx.destination);
  for (const [piece, hit] of Object.entries(HITS)) tape[piece].forEach((level, bar) => {
    if (!level) return;
    const out = new GainNode(ctx, { gain: level === 2 ? 0.7 : 0.25 }); out.connect(master);
    hit(ctx, out, noise, at + bar * BAR_SECONDS, bar);
  });
  return at;
}
