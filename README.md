# One Line at a Time

A phone call with a character whose head is too crowded to listen. Forty murmurs play at once. You speak, and everything stops. By staying with one thing at a time, you help him rebuild a song he can't remember: drums, then bass, then melody. Nobody can fail.

Built for the **Twilio Voice AI Hackathon, Track 2**. It is a story game, not therapy.

> **Status:** in progress. The call handling works in tests, and a placeholder character answers. The rules for the eight beats are written and tested but not connected to calls yet. The song and the screen are not built, and nothing has been tested on a live call. It replaces an earlier version, Midnight Exchange.

## How it works

```
Caller > Twilio ConversationRelay > our Node server > Claude
Our server > live events > pixel screen in the browser   (not built yet)
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Run it

```powershell
npm install
copy .env.example .env
npm run chat -- +15550000001
npm test
npm run typecheck
```

Add your `ANTHROPIC_API_KEY` to `.env` before running the chat.

## Docs

- [Plan](docs/PLAN.md), [call script](docs/CALL_SCRIPT.md), [my words](docs/MY_WORDS.md)
- [Architecture](docs/ARCHITECTURE.md), [screen events](docs/EVENTS.md), [safety](docs/SAFETY.md)
- [First live call](docs/FIRST_CALL.md), [playtest](docs/PLAYTEST.md)
- [Midnight Exchange archive](docs/archive/README.md)

## License

The code is [MIT](LICENSE). Audio has its own terms: [LICENSE-AUDIO.md](assets/audio/LICENSE-AUDIO.md).
