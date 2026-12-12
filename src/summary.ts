import Anthropic from "@anthropic-ai/sdk";
import { config } from "./config.ts";
import type { Msg } from "./llm.ts";

/** Flatten history to plain "Dot:/Caller:" lines (tool traffic and stage cues dropped). */
export function transcriptOf(history: Msg[]): string {
  const lines: string[] = [];
  for (const m of history) {
    const text = typeof m.content === "string"
      ? m.content
      : m.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    const t = text.trim();
    if (!t || t.startsWith("*the line clicks")) continue;
    lines.push(`${m.role === "assistant" ? "Dot" : "Caller"}: ${t}`);
  }
  return lines.join("\n");
}

export const fallbackSummary = (callCount: number, turns: number) =>
  `${turns} turns on call ${callCount}.`;

/** One or two sentences Dot can use to open the next call. Falls back if the LLM fails. */
export async function summarize(history: Msg[], prior: string, callCount: number): Promise<string> {
  const transcript = transcriptOf(history);
  if (transcript.length < 20) return prior || fallbackSummary(callCount, history.length);
  try {
    const client = new Anthropic();
    const res = await client.messages.create({
      model: config.model,
      max_tokens: 120,
      system:
        "You write private notes for Dot Marlowe, a phone operator, about a caller. Two sentences max, past tense. " +
        "Note specific claims, promises, lies caught and mood. No real personal data beyond a first name the caller gave.",
      messages: [{ role: "user", content: `Earlier notes: ${prior || "none"}\n\nThis call:\n${transcript.slice(-4000)}` }],
    });
    const t = res.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim();
    return t || fallbackSummary(callCount, history.length);
  } catch {
    return fallbackSummary(callCount, history.length);
  }
}
