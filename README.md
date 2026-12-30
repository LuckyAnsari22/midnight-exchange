# One Line at a Time

A phone call with a character whose head is too crowded to listen. Forty murmurs play at once. You speak, and everything stops. By staying with one thing at a time, you help her rebuild a song she can't remember: drums, then bass, then melody. Nobody can fail.

Everyone who hears the whole song leaves with their own tape: an arrangement made from how and when they brought each part back. It goes on her shelf. Still to come: her room will have one more thing in it when they call again.

Built for the **Twilio Voice AI Hackathon, Track 2**. It is a story game, not therapy.

> **Status:** in progress. The whole story plays in the terminal, with some of her lines still to be written, and the same code answers calls. The clips, the song and the finished pixel screen are not made yet. A tape plays at `/tape/<id>`, with placeholder sounds. The front page has a button that calls her from the browser. Nothing has been tested on a live call. It replaces an earlier version, Midnight Exchange.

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
