# One Line at a Time

**You phone someone whose mind is too loud to hear you. Speak, and the noise stops. Bring her back when she drifts, and together you find a song she has lost.**

It is a four-minute story you play with your voice, on an ordinary phone call. Nobody can fail. Built for the **Twilio Voice AI Hackathon, Track 2: Voice-First NPC**.

## What a call is like

| | What you hear | What you do | What happens |
|---|---|---|---|
| 1 | Forty murmurs at once, then her, racing: *"Is my bottle filled or not? Do I need to carry my hoodie or not?"* | Say anything | Everything stops. She heard you |
| 2 | *"Hi, what are you doing?"* She gives you one small thing to remember for her | Chat, and hold on to it | She trusts you with it |
| 3 | She asks what you heard her say | Tell her, or say you couldn't make it out | The **drums** come back |
| 4 | Her mind wanders off, and she misses your answer. *"Sorry, I didn't hear that. I was zoned out. Can you repeat it again for me?"* | Say it again | The **bass** comes back |
| 5 | *"The one I'm listening to right now is good. Or is it bad?"* | Say what you think | The **melody** comes back |
| 6 | The whole song | Listen | You leave with your own version of it |
| 7 | She asks about the small thing | Remember it, or don't | Either is fine. She says goodbye |

The words in italics are the maker's own. She is an AI character based on a real person's life, and says so if you ask.

**She is meant to drift.** It happens once, at a planned moment, and she always owns up to it.

## Why it exists

**When your mind is too loud to listen, nobody can tell, and it's hard to say so.**

In [five studies with 1,225 people](https://www.hks.harvard.edu/publications/conveying-and-detecting-listening-during-live-conversation), listeners' minds wandered 24% of the time, and speakers often believed they were being heard. In India, only [41% of people aged 15 to 24](https://www.unicef.org/india/press-releases/unicef-report-spotlights-mental-health-impact-covid-19-children-and-young-people) said it's good to seek support for mental health problems, against an average of 83% across 21 countries (UNICEF and Gallup, 2021).

**The challenge:** let a student feel a crowded mind from the inside, and practise bringing someone back kindly, in one ordinary phone call. No app, no score, no diagnosis, and we never save what they say. (Twilio, its speech service and Claude handle the words to run the call, under their own terms.)

**Our answer:** she drifts, she admits it, and you bring her back. Each time you stay with her, a piece of a lost song returns.

## Why it has to be a phone call

Most voice characters listen perfectly. She can't, so the things people usually do to a voice agent become the story:

| On the call | What it means here | How Twilio does it |
|---|---|---|
| You cut in | You reached her | ConversationRelay interruptions |
| She misses what you said | Her mind wandered | Live speech to text: our code knows you answered, and has her miss it on purpose |
| Her voice slows down | The noise has stopped | Changing her voice during the call (optional, and not tried live yet) |
| You go quiet | You are allowed to. She waits, then carries on | Events that say when each of you is speaking |
| You call again | She remembers the small thing, and nothing you said | The caller's number, stored only as a hash |

A screen can show the call as pixel art, but the call works without one.

## What works today

| Part | State |
|---|---|
| The whole story, in the terminal and on simulated calls | Works. Some of her lines are still to be written |
| Your own version of the song, at `/tape/<id>` | Works, with placeholder sounds |
| Calling her from the front page | Built, not tried on a live call |
| A real phone call | **Not tested yet** |
| The murmurs and the song | Not recorded yet |
| The finished pixel screen | Not drawn yet |

It replaces an earlier version, Midnight Exchange. It is a story game, not therapy.

## How it works

```
Caller > Twilio ConversationRelay > our Node server > Claude
Our server > live events > pixel screen in the browser   (not built yet)
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Run it

```powershell
npm install
npm run chat -- +15550000001
npm test
npm run typecheck
npm run words      # fails while any of her lines is still missing
npm run compare    # compares two Claude models; needs an API key
```

The chat needs no keys. It names each beat, and shows a missing line as `[TODO_LUCKY: ...]` with the question it is waiting on. To let Claude write her reactions, copy `.env.example` to `.env` and add your `ANTHROPIC_API_KEY`. Add `--screen` to see the screen events. Run it again with the same number to be a returning caller.

## Docs

- [Plan](docs/PLAN.md), [call script](docs/CALL_SCRIPT.md), [my words](docs/MY_WORDS.md)
- [Architecture](docs/ARCHITECTURE.md), [screen events](docs/EVENTS.md), [safety](docs/SAFETY.md)
- [First live call](docs/FIRST_CALL.md), [playtest](docs/PLAYTEST.md)
- [Midnight Exchange archive](docs/archive/README.md)

## License

The code is [MIT](LICENSE). Audio has its own terms: [LICENSE-AUDIO.md](assets/audio/LICENSE-AUDIO.md).
