/** Pure game rules. The culprit is fixed: Dot cut the line herself. Two clues convict her. */
export const CULPRIT = "dot";
export const CLUES_TO_CONVICT = 2;

export type EndingId = "truth" | "wrong";
export type Verdict =
  | { kind: "ending"; ending: EndingId; script: string }
  | { kind: "unproven"; script: string };

const norm = (s: string) => s.toLowerCase().replace(/[^a-z ]/g, " ");

/** Map free speech ("it was you, Dot", "Father Abel") to a resident id, or null. */
export function whoIs(text: string): string | null {
  const t = norm(text);
  if (/\b(abel|priest|father)\b/.test(t)) return "abel";
  if (/\b(harlan|keeper|old)\b/.test(t)) return "harlan";
  if (/\b(mina|girl|ferry)\b/.test(t)) return "mina";
  if (/\b(dot|operator|marlowe|you)\b/.test(t)) return "dot";
  return null;
}

export function judgeAccusation(who: string, cluesFound: string[]): Verdict {
  const id = whoIs(who);
  if (id === null) return { kind: "unproven", script: "The caller named nobody Dot knows. Ask them, in character, who exactly they mean." };
  if (id === CULPRIT) {
    if (cluesFound.length >= CLUES_TO_CONVICT)
      return { kind: "ending", ending: "truth", script: "They have proof. Dot confesses she cut the line to bury what the night log said. Speak her confession and a quiet goodbye, then stop." };
    return { kind: "unproven", script: "They name Dot but have no proof. She laughs it off, warns that guessing is how towns get hurt, and tells them to go find evidence. The game goes on." };
  }
  return { kind: "ending", ending: "wrong", script: "They accused an innocent resident. Dot sadly lets the accusation stand, the town turns on that person, and the case closes badly. Speak the bleak ending, then stop." };
}
