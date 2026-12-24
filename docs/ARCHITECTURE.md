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
| `src/call/session.ts` | Runs one call, across reconnects | Let `src/game/beats.ts` drive it |
| `src/game/beats.ts`, `events.ts` | The rules: `step(state, event)` returns new state and effects. Pure, **not connected to calls yet** | Connect it to `session.ts` |
| `src/call/relay-messages.ts`, `twiml.ts`, `signature.ts` | Twilio messages, markup, request signing | Add the play message |
| `src/call/silence.ts` | Two gentle lines, then quiet | Follow the beats |
| `src/character/llm.ts` | Streams Claude's lines. No tools | |
| `src/character/prompt.ts` | Placeholder character | Write the real one |
| `src/store/store.ts` | JSON file: hashed number, call count, date, daily usage | Add small-thing id, tape id, song progress |
| `src/store/limits.ts` | Daily limits | |
| `src/metrics.ts` | Time to first word | |

Not written yet: `src/safety/`, `src/live/`, `web/`, `content/*.json`, `Dockerfile`, and the scripts `sim-call.ts`, `build-audio.ts` and `check-words.ts`.

## How a call behaves

- **Signing:** `/relay` refuses a connection without a valid Twilio signature. Outside production, leaving `TWILIO_AUTH_TOKEN` empty turns the check off for local work, so never tunnel that to the internet.
- **Production:** with `NODE_ENV=production`, the server exits unless `TWILIO_AUTH_TOKEN` is set and `CALLER_HASH_SALT` is changed.
- **Interruptions:** the current reply is cut to what the caller heard. Earlier replies are never touched.
- **Reconnects:** calls are held in memory by `sessionId`. After a drop we wait 15 seconds, and a `setup` with `connectionType` `reconnect` carries on the same call. Words written meanwhile are held and then spoken. If our server restarted, the conversation is lost but the call is still not counted twice.
- **Privacy:** what a caller says is kept in memory until the call ends, and sent to Claude to write the reply. It is never saved or logged. Loading an old data file strips it.
- **Tests:** `test/helpers/harness.ts` runs the real server against a fake Claude and plays Twilio's side.

## Connecting the beats: what `session.ts` must do

- Give each event the seconds since the call started, and make a random `code` for the screen.
- Send `clip_finished` for the murmurs and the song. We have not found a Twilio message for this, so it may need a timer set to the clip's length. Without it the song never ends.
- Send `silence` about once a second, with how long both sides have been quiet.
- Wait for the farewell to finish before acting on `end_call`.
- Not apply the call time limit while `state.paused` is true, so a distressed caller is never cut off.
- Decide `remembered`, `wantsGame`, `aboutAi` and `distress` from the caller's words. The words themselves never enter the rules.

## Twilio facts

Read in Twilio's docs on 2026-12-24. **None of it has been tested on a live call.**

- **Voice:** a `config` message can change it mid-call. It applies to text sent afterwards.
- **Audio:** `play` takes `source`, `loop`, `preemptible` and `interruptible`. Not stated: file formats, or whether clips and speech stay in order.
- **Interruptions:** the `interrupt` message is described for speech playback. Not stated: whether one is sent when a caller interrupts a `play` clip. The opening beat depends on this.
- **Short replies:** `ignoreBackchannel` stops short acknowledgements such as "yeah" and "okay" from interrupting. Our markup turns it on, so a caller's first word might not stop the noise. It can be changed mid-call.
- **Reconnects:** `setup` carries `connectionType`, either `initial` or `reconnect`. Twilio says to load state by `sessionId`, which implies it stays the same, but does not say so outright. Close codes 1001, 1006, 1011, 1012 and 1013 trigger one.
- **Signing:** the WebSocket handshake carries `X-Twilio-Signature`. The docs do not say whether it covers the `wss://` or `https://` address, so we accept either.
- **Silence:** no event is sent. We need our own timer.

Sources: [TwiML](https://www.twilio.com/docs/voice/twiml/connect/conversationrelay), [messages](https://www.twilio.com/docs/voice/conversationrelay/websocket-messages), [changing settings mid-call](https://www.twilio.com/docs/voice/conversationrelay/dynamic-configuration), [best practices](https://www.twilio.com/docs/voice/conversationrelay/best-practices), [onboarding](https://www.twilio.com/docs/voice/conversationrelay/onboarding)
