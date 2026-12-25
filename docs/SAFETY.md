# Safety

**Draft. A first version is built, but neither the word list nor the wording has been checked against mental health guidance.** Prompt 7 in [PLAN.md](PLAN.md) covers that work. Do not open the line to the public before it is done.

## Rules

1. Safety beats story. If a caller sounds truly distressed, she drops the act, speaks plainly, and the game stops.
2. She never diagnoses, treats, or claims the game helps with anxiety.
3. She never says she is a person when asked.
4. We do not save, log or show what the caller said, including in a distress case.
5. Murmurs are ordinary phone and errand chatter, never a voice telling anyone what to do.

## Helplines

| Country | Line | Status |
|---|---|---|
| India | Tele MANAS, 14416, free, 24 hours | From the plan. Recheck on the official site before launch |
| US | TODO | Not verified. Do not ship without it |

## Still to write

- [ ] The plain words she says when she drops the act
- [ ] What to say when we don't know the caller's country
- [ ] Ten test calls, including callers who are only joking
- [ ] A review of `src/safety/distress.ts`. It matches plain English phrases, so it misses other languages and indirect wording. When unsure it stops the game
- [ ] A review of the `step_out`, `support` and `support_quiet` lines in `content/lines.json`
