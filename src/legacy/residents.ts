export type PersonaId = "dot" | "abel" | "harlan" | "mina";

export interface Resident {
  id: PersonaId;
  name: string;
  blurb: string;                       // how Dot describes them when patching through
  style: string;                       // how they speak
  clue: { id: string; text: string } | null;
  tts: { provider: "ElevenLabs" | "Google" | "Amazon"; voice?: string };
}

// Voice ids are overridable by env (VOICE_<ID>). Only Google's default Aoede is confirmed
// in Twilio's reference; the other Google names are unverified, so test them on a real call.
const v = (id: string, d?: string) => process.env[`VOICE_${id.toUpperCase()}`] ?? d;

export const RESIDENTS: Record<PersonaId, Resident> = {
  dot: {
    id: "dot", name: "Dot Marlowe", blurb: "the night operator", style: "dry, tired, warm underneath",
    clue: null, tts: { provider: "ElevenLabs", voice: v("dot", "UgBBYS2sOqTuMpoF3BR0") }, // documented default voice
  },
  abel: {
    id: "abel", name: "Father Abel", blurb: "the priest who stayed after the flood",
    style: "slow, gentle, evasive about anything he heard in confession",
    clue: { id: "cut_inside", text: "The line was cut from inside the exchange. Floodwater could not have reached that cable." },
    tts: { provider: "Google", voice: v("abel", "en-US-Chirp3-HD-Charon") },
  },
  harlan: {
    id: "harlan", name: "Old Harlan", blurb: "the lamp keeper, half drunk, all stubborn",
    style: "gruff, rambling, proud, swears mildly",
    clue: { id: "key_time", text: "Only the operator held the cabinet key the night of the flood." },
    tts: { provider: "Google", voice: v("harlan", "en-US-Chirp3-HD-Fenrir") },
  },
  mina: {
    id: "mina", name: "Mina Voss", blurb: "the ferry girl who sees everything",
    style: "quick, curious, whispers, hates being talked down to",
    clue: { id: "torn_log", text: "The night log for the flood has a page torn out, and scraps of it sit in the stove ash." },
    tts: { provider: "Google", voice: v("mina", "en-US-Chirp3-HD-Aoede") },
  },
};

export const isPersona = (x: unknown): x is PersonaId => typeof x === "string" && x in RESIDENTS;
