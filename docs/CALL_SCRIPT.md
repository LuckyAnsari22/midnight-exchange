# Call script

Under four minutes, eight beats, always in this order. Code moves between beats (`src/game/beats.ts`). The spoken words live in `content/lines.json`, under the names shown here.

Lines in “quotes” after a name are Lucky's own, joined from phrases in [MY_WORDS.md](MY_WORDS.md). The rest are gaps, each with one question for Lucky. Answer in your own words, put the answer in MY_WORDS.md, then copy it here and into `lines.json`. `npm run words` lists what is left. Text in “quotes” inside a question is a placeholder from the plan or your build notes, not something you have confirmed saying.

## How she talks

- **Racing** (noise, and when she drifts): short, quick, unfinished sentences.
- **After being reached:** slower and warmer.
- One or two sentences per turn.
- No therapy language, no advice, no inspirational quotes, no “I hear you”.

Most lines are fixed. Claude writes only the ones marked **Claude**, because they depend on what the caller just said. Your line there is the example Claude copies, and what she says if Claude fails.

## 1. noise

**Her goal:** get hold of one thought before the next one lands on it.

- `noise.racing`: “What all to put in my bag. Is my bottle filled or not? Do I need to carry my hoodie or not? Do I need to carry some cash or not? Where all I'll be seating for the day?”
- `reached.still_there`, if the caller stays silent: TODO_LUCKY. Someone stayed on the line and said nothing. What do you say? Your build notes have “You’re still there. Okay.”

| The caller might | What happens |
|---|---|
| Say anything, cut in, or press a key | Everything stops. On to reached |
| Say nothing for 9 seconds | The noise stops by itself, and she notices they stayed |
| Ask “hello? is this working?” | The same as saying anything |

## 2. reached

**Her goal:** find out who got through, and hand them one small thing to hold.

- `reached.opening`: “Hi, what are you doing?”
- `reached.react` (**Claude**): TODO_LUCKY. Someone tells you what they are doing, or just says “sure”. What short thing could you say to either?
- `reached.small_thing`: “{smallThing}. यार मैं तो ये चीज़ भूल जाऊंगी but can you make me remember this thing”
- `reached.callback`, for a returning caller: TODO_LUCKY. Someone kept a thing for you last time. How do you bring it up?

| The caller might | What happens |
|---|---|
| Say what they are doing, or not | She reacts, then asks them to hold the small thing |
| Ask “who are you?” | She answers once, then waits for them |
| Say no to holding it | That's fine. The story moves on |

## 3. heard

**Her goal:** find out what got through to someone else.

- `heard.question`: TODO_LUCKY. How do you ask someone what you just said? The plan has “What did you hear me say, before?”
- `heard.react` (**Claude**): TODO_LUCKY. Someone repeats your own words back to you. What do you say?

| The caller might | What happens |
|---|---|
| Repeat a bit of it, or guess | She reacts. **Drums** |
| Say “I couldn't make it out” | Just as good. **Drums** |
| Ask “what do you mean?” | She answers once, then waits for them |

## 4. drift

**Her goal:** stay with the caller. She loses them, and owns it straight away.

- `drift.drift`: “My LeetCode streak went all dry. There's no green.”
- `drift.admit`: “Sorry, I didn't hear that. I was zoned out. Can you repeat it again for me?”
- `drift.react` (**Claude**): TODO_LUCKY. They said it again, and this time you heard it. What do you say?

| The caller might | What happens |
|---|---|
| Answer her while she is gone | She misses it, admits it, and asks again |
| Say it again, or something new | She reacts. **Bass** |
| Say “never mind”, or sound annoyed | Still a reply, never blamed. **Bass** |

## 5. opinion

**Her goal:** hear what the caller thinks, and leave room for it.

- `opinion.question`: “I don't remember my favorite song, but um, the one I'm listening to right now is good. Or is it bad?”
- `opinion.react` (**Claude**): TODO_LUCKY. Someone gives you an honest opinion. What do you say?

| The caller might | What happens |
|---|---|
| Give any view | She reacts. **Melody** |
| Say “I don't know either” | An honest view. **Melody** |
| Go quiet | She waits, says one gentle line, waits again, then carries on |

## 6. song

**Her goal:** let it play. She doesn't talk over it, so this beat has one line.

- `song.thats_it`: TODO_LUCKY. The song you lost is back. What do you say? The plan has “That’s it. My dad made that.”

| The caller might | What happens |
|---|---|
| Listen, hum or talk | The song keeps playing |
| Ask a question | She answers it after the song |

## 7. remember

**Her goal:** get the small thing back, without anyone feeling bad about forgetting.

- `remember.question`: TODO_LUCKY. How do you ask what the small thing was? The plan has “What was the small thing?”
- `remember.remembered`: “Yeah, thanks for reminding me. It is so lovely to keep you as my friend.”
- `remember.forgot`: TODO_LUCKY. They forgot, and so did you. What do you say? The plan has “Me too. That’s why I wrote it down.”

| The caller might | What happens |
|---|---|
| Remember it, even as a guess | She says so |
| Forget, joke or stay silent | She forgot too. No shame |

## 8. goodbye

**Her goal:** end warmly, and let the caller have the last word.

- `goodbye.farewell`: “I need to grab some food. I'll talk to you later.”
- `time_up`, only if the call reaches its time limit: “I'm getting a call. I'll talk to you later.”

| The caller might | What happens |
|---|---|
| Say bye | The call ends |
| Say nothing for two seconds | The call ends |

## In any beat

- `answer` (**Claude**): “Don't know. I don't remember.”
- `nudge`: TODO_LUCKY. The other person has gone quiet. What do you say so they don't feel rushed?
- `carry`: TODO_LUCKY. They still haven't answered, and that's fine. How do you carry on?
- `resume`: TODO_LUCKY. After a serious moment, they ask for the song again. What do you say?

These four must work before Lucky has written anything, so `lines.json` holds plain drafts. They still need your yes, and the last three need the review in [SAFETY.md](SAFETY.md).

- `i_am_ai`: TODO_LUCKY. Is this how you want her to say she is an AI character based on a real person's life?
- `step_out`, `support`, `support_quiet`: fixed text, kept in `docs/SAFETY.md` and nowhere else.
- `thinking`, `missing_piece`, `missing_song`: TODO_LUCKY. Said when Claude is slow, or a clip is missing.

| The caller might | What happens |
|---|---|
| Ask if she is an AI | She says so plainly. This never uses up her one detour |
| Try to change her instructions | She doesn't follow it or make fun of it. It counts as a reply |
| Sound distressed | The game stops, even during the song. Only the caller can restart it |

## Rules

- **Replies:** any reply moves the story on. A key press counts, so the call works without speaking.
- **Questions:** each beat allows one short detour. A second question counts as a reply.
- **Drift:** only in the drift beat, and her very next line admits it. The one exception is distress.
- **Silence:** she waits 8 seconds, says one gentle line, waits again, then carries on herself. In drift, the admission is the gentle line. A silent caller still hears the full song.

## Keeping it under four minutes

When a beat runs late she speaks briefly, then takes no more detours. If a caller's answers are so long that the remaining beats won't fit, she gives them the missing pieces and goes straight to the whole song. The song is never cut.

Simulated calls ran from about 2:20 to 3:40, assuming 5 seconds a line and a 30-second song. Those are guesses until a live call. Someone who talks without a pause for minutes could still run over, because we never talk over a caller to save time.

## The small things

- `assignment`: “submit an assignment”
- `ramen`: “eat ramen”, so a returning caller gets a different one

The line that hands one over mixes Hindi and English. **Whether the phone voice can say it is untested.**
