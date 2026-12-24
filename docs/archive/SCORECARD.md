> Archived. This describes Midnight Exchange, the earlier version of this project. File paths below are from before the move.

# Scorecard against the judging criteria

Five equal criteria (Devpost rules). Scores are my own estimate, not data. "Blocked on" names what only a live call or a person can unblock.

| Criterion | Now | What gets it to 9-10 | Blocked on |
|---|---|---|---|
| Technological Implementation | 4 | Live ConversationRelay call with barge-in, in-session voice switch, silence handling, memory, published p50/p95 latency from `/metrics`, tests | Live Twilio number, API key |
| Design | 3 | First 30s hook, natural turn-taking, a fitting voice per character, graceful error lines, tuned `interruptSensitivity` and `speechTimeout` | Real calls, listening and tuning |
| Potential Impact | 4 | A reason to call back: goal, endings, clues, shared rumours. Playtest with 5+ real people | Playtesters |
| Innovation | 6 | Switchboard patch-through between distinct voices in one call, shared world, return-gated reveal | Live proof that the voice switch works |
| Presentation | 0 | Live-call video under 3 min, live call in first 15s, architecture diagram, clear README | Recording after polish |

## Done in code
Goal and endings, residents, memory, rumours, SMS telegram, summaries, guardrails, demo mode, case board, latency metrics, silence nudges, 19 tests.

## Not done, and why it matters most
1. **No live call yet.** Everything above "Now" is unproven until a real call runs.
2. **No playtest.** Whether it is fun is unknown.
3. **No video.**
