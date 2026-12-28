# Architecture

```
Caller > Twilio ConversationRelay > our Node server > Claude
Our server > live events > pixel screen in the browser   (events are sent; the screen is not built)
```

Twilio handles speech to text, text to speech and interruptions. It talks to our server over a WebSocket at `/relay`.

## Where the code is

| File | Job | Next |
|---|---|---|
| `src/server.ts` | HTTP routes, opens `/relay` | Add the screen and judges' page |
| `src/config.ts` | Settings, and what production requires | |
| `src/call/session.ts` | One call's connection: Twilio messages, voices, reconnects, saving | |
| `src/call/director.ts` | Runs the story for calls and the terminal: timing, lines, interruptions, failures | |
| `src/call/relay-messages.ts`, `twiml.ts`, `signature.ts` | Twilio messages in and out, markup, request signing | Check the playback events on a live call |
| `src/call/browser.ts` | Tokens for calls from a web page, given out at `/call-token` | A live test |
| `web/call/` | The front page. `flow.js` is what it shows at each moment, pure. `call.js` runs the call with Twilio's Voice JavaScript SDK | A live test |
| `src/call/clips.ts` | Finds the clips and reads their lengths. Serves them on `/audio/`. See [AUDIO.md](AUDIO.md) | Real recordings |
| `src/live/hub.ts` | Sends screen events to browsers on `/live` | |
| `src/game/beats.ts`, `events.ts` | The rules: `step(state, event)` returns new state and effects. Pure | |
| `src/game/tape.ts` | Turns how a caller played into their own arrangement of the song. Pure | Check its time steps on real calls |
| `web/player/` | The page that plays a tape: `cassette.js` draws it, `sound.js` makes the placeholder sounds, `player.js` runs it | Swap in the real recordings |
| `src/game/listen.ts` | Turns the caller's words into an event | Test on real speech |
| `src/safety/distress.ts` | Spots distress twice: word matching, then Claude's judgement. Unreviewed | Prompt 7 |
| `src/content.ts`, `content/` | Fixed lines, small things and the gaps in them | Replace every `TODO_LUCKY` |
| `src/character/prompt.ts` | What Claude is told for one line: beat goal, approved lines, length limit | |
| `src/character/llm.ts`, `claude.ts` | Asks Claude, and enforces the limit. No tools | Pick the model with `npm run compare` |
| `src/store/store.ts` | JSON file: hashed number, call count, date, small-thing id, tape ids, song progress, daily usage | |
| `src/store/limits.ts` | Daily limits | |
| `src/stop.ts` | Stops the server without cutting anyone off | |
| `src/metrics.ts` | Reply times against Twilio's 1.2 s target, and how calls ended. Shown at `/metrics` | Real numbers from live calls |

Not written yet: the finished screen (`web/board/` has only the rough room in three palettes) and the real recordings. For running it online, see [HOSTING.md](HOSTING.md).

## How a call behaves

- **Signing:** `/relay` refuses a connection without a valid Twilio signature. Outside production, leaving `TWILIO_AUTH_TOKEN` empty turns the check off for local work, so never tunnel that to the internet.
- **Production:** with `NODE_ENV=production`, the server exits unless `TWILIO_AUTH_TOKEN` is set, `CALLER_HASH_SALT` is changed, `docs/SAFETY.md` holds the three verified texts, and no clip is a placeholder.
- **Saving:** a new file is written, then swapped in, so a crash never leaves half a file. A damaged file is put aside and the copy from the last good start is used. If saving fails, the call goes on and `/health` turns 503 until it works.
- **Stopping:** new callers hear that the line is busy. Calls get `DRAIN_SECONDS` to finish. The rest are saved and closed with 1012, and Twilio reconnects them. The story then starts again, because a conversation is never written to disk.
- **Interruptions:** the current reply is cut to what the caller heard. Earlier replies are never touched.
- **Reconnects:** calls are held in memory by `sessionId`. After a drop we wait 15 seconds, and a `setup` with `connectionType` `reconnect` carries on the same call. Words written meanwhile are held. We first hear what Twilio replays from the gap, and if the caller spoke, the held words are dropped. If our server restarted, the conversation is lost but the call is still not counted twice.
- **Privacy:** what a caller says is kept in memory until the call ends, and sent to Claude to write the reply. It is never saved or logged. Loading an old data file strips it.
- **Tests:** `test/helpers/harness.ts` runs the real server against a fake Claude. `npm run sim` plays whole calls through a fake Twilio with seven scripted callers, and the tests run it too. It follows Twilio's docs and guesses where they are silent, so it does not replace a live call.

## How the story runs

- **Who writes what:** Claude writes only her reactions, and her answers to questions. Everything else is a fixed line. What she says after distress is fixed too, in `docs/SAFETY.md`.
- **What Claude gets:** the beat's goal, up to five lines approved by Lucky, and a word limit, all in the system prompt, where a caller can't write. The messages hold only what was said. The limit is enforced in code as the text streams.
- **Gaps:** a line Lucky hasn't given yet is spoken as `[TODO_LUCKY: the question]`, in the terminal and on a call. Gaps are never sent to Claude. Run `npm run words` before going live.
- **Models:** Anthropic's [model page](https://platform.claude.com/docs/en/models/overview), read 2026-12-25, rates Claude Haiku 5.5 (`claude-haiku-5-5`) "Fastest" and Claude Sonnet 5.6 (`claude-sonnet-5-6`) "Fast". **Neither has been measured here yet.** They think before speaking, which counts towards `max_tokens`, so we ask for low effort and leave room.
- **One thing at a time:** the director sends some speech or one clip, waits until it has finished, then sends the next. Everything it sends can be replaced. So a newer turn always stops an older one, and nothing old waits at Twilio.
- **Knowing when she has finished:** Twilio reports when her voice starts and stops and what was played. For clips we use the recording's real length. If those reports never come, she allows 10 seconds a line, and a caller who answers sooner is believed.
- **The noise:** any sound, key press or interruption silences it with a short silent clip, then tells the screen, then thinks about a reply. Twilio has no "stop" message.
- **Talking too soon:** a line counts once half of it has been heard. If it was cut off before that, she says it once more. If the caller adds something before she makes a sound, she drops her reply and answers all of it.
- **Time limit:** never applies after distress. If the caller then stays silent for five minutes, the call ends.

## When something fails

| Failure | What the caller hears |
|---|---|
| Claude has said nothing for 2.5 seconds | `thinking`, then the reply |
| Claude has said nothing for 6 seconds, or is down | The fixed line for that moment |
| The murmurs are missing | Her racing thoughts start at once |
| Drums or bass are missing | `missing_piece`, and the piece still counts. The melody has no clip: it starts the song |
| The whole song is missing | `missing_song`, then the story carries on |
| Twilio can't connect to us, or refuses our voice settings | `FAILED_LINE`, said by Twilio. The error code is logged |
| Her second voice is refused | The same lines in one voice. If going back to her normal voice fails, we try once more |

## Twilio facts

Read in Twilio's docs on 2026-12-25. **None of it has been tested on a live call.**

- **Play:** `source`, `loop`, `preemptible` and `interruptible`. A preemptible clip or line is stopped by the next one.
- **Interrupt:** sent when the caller speaks over speech playback, with `utteranceUntilInterrupt`. `interruptible="any"` lets a key press stop her too.
- **Config:** a new voice applies to text sent afterwards, so we send it between replies. If any value is wrong the whole message is refused with an `error`, and the call goes on as before.
- **Endings:** `<Connect action>` is called when the session ends, with `SessionStatus` and, after a failure, `ErrorCode`. A wrong voice or speech model never reaches `/relay`: it fails with 64101. Read 2026-12-28.
- **Keys:** a `dtmf` message with one `digit`.
- **Playback:** `events="speaker-events tokens-played"` reports when she or the caller is speaking, and what was just played.
- **Input while she speaks:** `reportInputDuringAgentSpeech` is `none` by default, so distress during the song would never reach us. We set `any`.
- **Short replies:** `ignoreBackchannel` stops "yeah" and "okay" from interrupting. We keep it off for the noise and turn it on afterwards.
- **Reconnects:** Twilio keeps up to 500 events, or 10 seconds, and replays them after a `setup` with `connectionType` `reconnect`. It tries three times per drop and five times per call.
- **Silence:** no event is sent. We time it.

### What the docs don't answer

1. The exact messages for `agentSpeaking`, `clientSpeaking` and `tokens-played`. We assume the documented `info` shape.
2. Whether `agentSpeaking` also covers clips.
3. Whether a caller who speaks over a clip causes an `interrupt`, and what it contains.
4. Whether a key press causes an `interrupt` as well as a `dtmf`.
5. Which audio formats `play` accepts. See [AUDIO.md](AUDIO.md).
6. Whether we are told when a clip can't be fetched or played, and how.
7. Whether `utteranceUntilInterrupt` covers the whole reply or only its last part, and whether it is spelled as we sent it.
8. What happens to a reply that was half sent when the connection dropped, and whether speech goes on during the gap.
9. Whether `sessionId` stays the same after a reconnect. It is implied, not stated.
10. Whether the WebSocket signature covers the `wss://` or `https://` address. We accept either.

Sources: [TwiML](https://www.twilio.com/docs/voice/twiml/connect/conversationrelay), [messages](https://www.twilio.com/docs/voice/conversationrelay/websocket-messages), [changing settings mid-call](https://www.twilio.com/docs/voice/conversationrelay/dynamic-configuration), [best practices](https://www.twilio.com/docs/voice/conversationrelay/best-practices), [onboarding](https://www.twilio.com/docs/voice/conversationrelay/onboarding)
