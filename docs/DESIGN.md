# Game design

**Goal:** someone cut the exchange line on the night of the flood. In up to three calls, work out who and accuse them.

## Loop
1. Call the exchange. Dot Marlowe, the night operator, answers and (on later calls) opens with a specific callback.
2. Ask Dot to patch you through. She connects you to a resident on the same call, in a different voice:
   - **Father Abel** (clue: the cut came from inside the exchange)
   - **Old Harlan** (clue: only the operator held the cabinet key)
   - **Mina Voss** (clue: a page is torn from the night log)
3. Residents give up a clue only if you earn it (honesty, kindness, cleverness). Lies cost trust everywhere.
4. Accuse. With **2+ clues**, naming Dot ends the case with the truth. With fewer, she laughs it off and the game goes on. Naming an innocent ends the case badly.

## Why voice and memory
- Voice: the switchboard is the interface. The patch-through click is the "wow", and each voice is distinct.
- Memory: claims, promises, trust, clues and what Dot heard from the residents persist across calls and change how she acts.
- Shared world: fictional claims become rumours later callers hear. Cases closed are tallied on the public board.

## Status of risky assumptions
| Assumption | Status |
|---|---|
| `end` message with `handoffData` plus `<Connect action>` re-enters TwiML with a new voice | Unverified, test first on a live call |
| Google Chirp3-HD voice names other than Aoede | Unverified, override with `VOICE_<ID>` env vars |
| Speech finishes playing before `end` (we wait ~60 ms per character) | Heuristic, replace with `tokens-played` |
| Per-segment summaries (only the last segment is summarised) | Known gap |

## Roadmap
- [x] Persona, memory ledger, shared rumours, guardrails
- [x] LLM summaries, optional SMS telegram
- [x] Goal, clues, accusation, endings
- [x] Residents and patch-through handoff (text-tested only)
- [x] Demo mode and public case board
- [ ] **Live call on a Twilio number; verify handoff, voices, barge-in**
- [ ] Latency measurements and tuning
- [ ] Browser "call" page
- [ ] Demo video, Devpost submission
- [ ] Optional: Conversation Memory / Orchestrator layer
