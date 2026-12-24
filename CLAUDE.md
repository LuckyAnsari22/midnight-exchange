# One Line at a Time

A voice-first NPC for the Twilio Voice AI Hackathon, Track 2. Deadline: Jan 25, 2027, 5pm PT.
You phone a character whose head is crowded. You speak, and everything stops. Together you rebuild a song: drums, bass, melody. A pixel screen shows it live, but the call works without it.

`docs/PLAN.md` is the source of truth. If Lucky's request and the plan disagree, stop and ask.

## Rules

1. Code decides the beats. Claude only writes spoken lines.
2. Never invent a fact about Lucky's life. If a line needs one, write `TODO_LUCKY` and ask.
3. Never save, log or show what a caller says. Save only: hashed number, call count, small-thing id, tape id, song progress, date. A tape is the caller's copy of the song they rebuilt; its id contains no caller words.
4. No failing, no score, no blame, no hang-up as punishment.
5. If asked, he says plainly that he is an AI character based on a real person's life.
6. Safety beats story, always.
7. Check Twilio features against current Twilio docs before using them. Say when something is untested on a live call.
8. Small commits. Tests and typecheck pass before each one. Scripts must work in PowerShell.
9. Add a dependency only after telling Lucky why.
10. Never read or print `.env`.

## Beats, in order

noise > reached > heard (drums) > drift (bass) > opinion (melody) > song > remember > goodbye

## Where things go

- `src/server.ts`: routes only. `src/call/`: one phone call and its Twilio messages.
- `src/game/`: pure beat rules. `src/character/`: prompt and Claude. `src/safety/`: distress handling.
- `src/store/`: saved data and limits. `src/live/`: events to screens.
- `web/`: plain HTML and JavaScript modules, no framework, no build step.
- `content/`: fixed lines, each with a source of `MY_WORDS` or `TODO_LUCKY`.

## Right now

Midnight Exchange is gone. A placeholder character answers and chats. The beat rules exist in `src/game/beats.ts` but are not connected to calls, and there is no song or screen yet. His fixed lines in `src/` are placeholders too (`TODO_LUCKY`). Nothing has run on a live call, and `docs/SAFETY.md` must be finished before the number is public.

## Commands

```powershell
npm test
npm run typecheck
npm run chat -- +15550000001
```
