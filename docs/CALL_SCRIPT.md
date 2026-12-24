# Call script

Under four minutes, eight beats, always in this order. The rules live in `src/game/beats.ts`. Code moves between beats; Claude only writes his reactions and answers. The full set of lines is in `content/lines.json`.

Lines in quotes are placeholders from the plan or Lucky's build notes, not confirmed as Lucky's own words. Each needs a replacement from [MY_WORDS.md](MY_WORDS.md).

| Beat | Goal | His line (placeholder) | Moves on when |
|---|---|---|---|
| noise | Feel the crowd | Forty murmurs, then him talking too fast: TODO_LUCKY | Speech, an interruption, any key, or 9 seconds of silence |
| reached | Everything stops | “Oh. You stopped it. Who’s this?” After silence: “You’re still there. Okay.” | Any reply |
| | He asks them to hold one small thing | TODO_LUCKY. For a returning caller, first one line about last time's | Any reply |
| heard | The caller reflects him back | “What did you hear me say, before?” | Any reply. **Drums** |
| drift | He misses the reply and owns it | He drifts: TODO_LUCKY. Then “Sorry. I was nodding. Say it again?” | Any reply after he admits it. **Bass** |
| opinion | He waits for the caller's view | “I never know what I think. What do you think?” | Any reply. **Melody** |
| song | The whole tune plays | “That’s it. My dad made that.” | The tune ends. Nothing cuts it except distress |
| remember | Forgetting without shame | “What was the small thing?” If forgotten: “Me too. That’s why I wrote it down.” If remembered: TODO_LUCKY | Any reply |
| goodbye | A warm end | TODO_LUCKY | A last word, or two quiet seconds |

## Rules

- **Replies:** any reply moves the story on. A key press counts as a reply, so the call works without speaking.
- **Questions:** each beat allows one short detour. A second question counts as a reply. A question during the song is answered after it.
- **AI:** if asked, he always says he is an AI character based on a real person's life. This never uses up the detour.
- **Drift:** only in the drift beat, and his very next line admits it. The one exception is distress.
- **Silence:** he waits 8 seconds, says one gentle line, waits again, then carries on himself. In drift, the admission is the gentle line. A silent caller still hears the full song. In remember, silence counts as forgetting.
- **Distress:** the game stops in any beat, even during the song. Only the caller can restart it. See [SAFETY.md](SAFETY.md).

## Keeping it under four minutes

When a beat runs late he speaks briefly, then takes no more detours. If a caller's answers are so long that the remaining beats won't fit, he gives them the missing pieces and goes straight to the whole song. The song is never cut.

Simulated calls ran from about 2:20 to 3:40, assuming 5 seconds a line and a 30-second song. Those are guesses until a live call. Someone who talks without a pause for minutes could still run over, because we never talk over a caller to save time.

## Open questions

1. What are the small things? Only the stove comes from the plan. The window and the phone charger in `content/small-things.json` are stand-ins. TODO_LUCKY
