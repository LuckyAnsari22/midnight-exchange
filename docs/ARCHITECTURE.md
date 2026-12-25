# Architecture

```
Caller > Twilio ConversationRelay > our Node server > Claude
Our server > live events > pixel screen in the browser   (not built yet)
```

Twilio handles speech to text, text to speech and interruptions. It talks to our server over a WebSocket at `/relay`.

## Where the code is

| File | Job | Next |
|---|---|---|
| `src/server.ts` | HTTP routes, opens `/relay` | Add the screen and judges' page |
| `src/config.ts` | Settings, and what production requires | |
| `src/call/session.ts` | One call's connection: Twilio messages, reconnects, saving | Send the play message, send screen events |
| `src/call/director.ts` | Runs the story for calls and the terminal: timing, lines, interruptions | Replace the speech-time guess with measurements |
| `src/call/relay-messages.ts`, `twiml.ts`, `signature.ts` | Twilio messages, markup, request signing | Add the play message |
| `src/game/beats.ts`, `events.ts` | The rules: `step(state, event)` returns new state and effects. Pure | |
| `src/game/listen.ts` | Turns the caller's words into an event | Test on real speech |
| `src/safety/distress.ts` | Spots distress by plain word matching. English only, unreviewed | Prompt 7 |
| `src/content.ts`, `content/` | Fixed lines, small things and the gaps in them | Replace every `TODO_LUCKY` |
| `src/character/prompt.ts` | What Claude is told for one line: beat goal, approved lines, length limit | |
| `src/character/llm.ts` | Asks Claude, and enforces the limit. No tools | Pick the model with `npm run compare` |
| `src/store/store.ts` | JSON file: hashed number, call count, date, small-thing id, tape id, song progress, daily usage | |
| `src/store/limits.ts` | Daily limits | |
| `src/metrics.ts` | Time to first word | |

Not written yet: `src/live/`, `web/`, the audio clips, `Dockerfile`, and the scripts `sim-call.ts` and `build-audio.ts`.

## How a call behaves

- **Signing:** `/relay` refuses a connection without a valid Twilio signature. Outside production, leaving `TWILIO_AUTH_TOKEN` empty turns the check off for local work, so never tunnel that to the internet.
- **Production:** with `NODE_ENV=production`, the server exits unless `TWILIO_AUTH_TOKEN` is set and `CALLER_HASH_SALT` is changed.
- **Interruptions:** the current reply is cut to what the caller heard. Earlier replies are never touched.
- **Reconnects:** calls are held in memory by `sessionId`. After a drop we wait 15 seconds, and a `setup` with `connectionType` `reconnect` carries on the same call. Words written meanwhile are held and then spoken. If our server restarted, the conversation is lost but the call is still not counted twice.
- **Privacy:** what a caller says is kept in memory until the call ends, and sent to Claude to write the reply. It is never saved or logged. Loading an old data file strips it.
- **Tests:** `test/helpers/harness.ts` runs the real server against a fake Claude and plays Twilio's side.

## How the story runs

- **Who writes what:** Claude writes only her reactions, her answers to questions, and support after distress. Everything else is a fixed line. If Claude fails or takes over 6 seconds, she says the fixed line instead.
- **What Claude gets:** the beat's goal, up to five lines approved by Lucky, and a word limit, all in the system prompt, where a caller can't write. The messages hold only what was said. The limit is enforced in code as the text streams.
- **Gaps:** a line Lucky hasn't given yet is spoken as `[TODO_LUCKY: the question]`, in the terminal and on a call. Gaps are never sent to Claude. Run `npm run words` before going live.
- **Models:** Anthropic's [model page](https://platform.claude.com/docs/en/models/overview), read 2026-12-25, rates Claude Haiku 5.5 (`claude-haiku-5-5`) "Fastest" and Claude Sonnet 5.6 (`claude-sonnet-5-6`) "Fast". **Neither has been measured here yet.** They think before speaking, which counts towards `max_tokens`, so we ask for low effort and leave room.
- **Timing:** Twilio does not report when speech or a clip finishes, so the director estimates it: 0.06 seconds per character, plus each clip's length. **This is a guess until a live call.**
- **Talking too soon:** words spoken before the caller has heard her question do not move the story on. If they cut the question off, she asks it again.
- **Clips:** none are recorded, so calls skip them. The terminal prints a note instead.
- **Time limit:** never applies after distress. If the caller then stays silent for five minutes, the call ends.

## Twilio facts

Read in Twilio's docs on 2026-12-24. **None of it has been tested on a live call.**

- **Voice:** a `config` message can change it mid-call. It applies to text sent afterwards.
- **Audio:** `play` takes `source`, `loop`, `preemptible` and `interruptible`. Not stated: file formats, or whether clips and speech stay in order.
- **Interruptions:** the `interrupt` message is described for speech playback. Not stated: whether one is sent when a caller interrupts a `play` clip. The opening beat depends on this.
- **Short replies:** `ignoreBackchannel` stops short acknowledgements such as "yeah" and "okay" from interrupting. Our markup turns it on, so a caller's first word might not stop the noise. It can be changed mid-call.
- **Reconnects:** `setup` carries `connectionType`, either `initial` or `reconnect`. Twilio says to load state by `sessionId`, which implies it stays the same, but does not say so outright. Close codes 1001, 1006, 1011, 1012 and 1013 trigger one.
- **Signing:** the WebSocket handshake carries `X-Twilio-Signature`. The docs do not say whether it covers the `wss://` or `https://` address, so we accept either.
- **Silence and endings:** no event is sent for silence, or when speech or a clip finishes. We time both ourselves.

Sources: [TwiML](https://www.twilio.com/docs/voice/twiml/connect/conversationrelay), [messages](https://www.twilio.com/docs/voice/conversationrelay/websocket-messages), [changing settings mid-call](https://www.twilio.com/docs/voice/conversationrelay/dynamic-configuration), [best practices](https://www.twilio.com/docs/voice/conversationrelay/best-practices), [onboarding](https://www.twilio.com/docs/voice/conversationrelay/onboarding)
