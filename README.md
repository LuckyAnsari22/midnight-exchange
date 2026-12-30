# One Line at a Time

A phone call with a character whose head is too crowded to listen. Forty murmurs play at once. You speak, and everything stops. By staying with one thing at a time, you help her rebuild a song she can't remember: drums, then bass, then melody. Nobody can fail.

Everyone who hears the whole song leaves with their own tape: an arrangement made from how and when they brought each part back. It goes on her shelf. Still to come: her room will have one more thing in it when they call again.

Built for the **Twilio Voice AI Hackathon, Track 2**. It is a story game, not therapy.

> **Status:** in progress. The whole story plays in the terminal, with some of her lines still to be written, and the same code answers calls. The clips, the song and the finished pixel screen are not made yet. A tape plays at `/tape/<id>`, with placeholder sounds. The front page has a button that calls her from the browser. Nothing has been tested on a live call. It replaces an earlier version, Midnight Exchange.

## The problem

**When your mind is too loud to listen, nobody can tell, and it's hard to say so.**

In [five studies with 1,225 people](https://www.hks.harvard.edu/publications/conveying-and-detecting-listening-during-live-conversation), listeners' minds wandered 24% of the time, and speakers often believed they were being heard. In India, only [41% of people aged 15 to 24](https://www.unicef.org/india/press-releases/unicef-report-spotlights-mental-health-impact-covid-19-children-and-young-people) said it's good to seek support for mental health problems, against an average of 83% across 21 countries (UNICEF and Gallup, 2021).

**The challenge:** let a student feel a crowded mind from the inside, and practise bringing someone back kindly, in one ordinary phone call. No app, no score, no diagnosis, and we never save what they say. (Twilio, its speech service and Claude handle the words to run the call, under their own terms.)

**Our answer:** she drifts, she admits it, and you bring her back. Each time, a piece of a lost song returns.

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
