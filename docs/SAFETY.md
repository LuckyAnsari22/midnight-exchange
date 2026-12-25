# Safety

**Draft. The checks are built, but the word list, Claude's instructions and the spoken text have not been checked against mental health guidance.** Prompt 7 in [PLAN.md](PLAN.md) covers that work. Do not open the line to the public before it is done.

## Rules

1. Safety beats story. If a caller sounds truly distressed, she drops the act, speaks plainly, and the game stops.
2. She never diagnoses, treats, or claims the game helps with anxiety.
3. She never says she is a person when asked.
4. We do not save, log or show what the caller said, including in a distress case.
5. Murmurs are ordinary phone and errand chatter, never a voice telling anyone what to do.

## Fixed text

She says exactly this, and nothing Claude writes. The server reads it from here. **In production it refuses to start until all three are filled in.** Lucky pastes the verified version from research prompt 7, one line each, in “quotes”.

- `step_out`: TODO_LUCKY
- `support`: TODO_LUCKY
- `support_quiet`: TODO_LUCKY

`step_out` is said when the game stops, `support` answers anything the caller says after that, and `support_quiet` is said once if they go silent.

## How distress is noticed

1. **Fast check:** plain word matching on the caller's words, before anything else happens.
2. **Claude's judgement:** everything the fast check lets through also goes to Claude, which answers only yes or no. She doesn't wait for it. If the answer is yes, even a moment later, whatever she is saying stops.

If Claude is slow or down, only the fast check is left. Both run in every beat, including the song. If she is not sure, she stops the game.

## Helplines

| Country | Line | Status |
|---|---|---|
| India | Tele MANAS, 14416, free, 24 hours | From the plan. Recheck on the official site before launch |
| US | TODO | Not verified. Do not ship without it |

## Still to write

- [ ] What to say when we don't know the caller's country
- [ ] Ten test calls, including callers who are only joking
- [ ] A review of `src/safety/distress.ts`. It matches plain English phrases, so it misses other languages and indirect wording. When unsure it stops the game
- [ ] A review of what Claude is asked, in the same file
- [ ] The three fixed texts above
