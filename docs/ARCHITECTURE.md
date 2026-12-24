# Architecture

```
Caller > Twilio ConversationRelay > our Node server > Claude
Our server > live events > pixel screen in the browser   (not built yet)
```

Twilio handles speech to text, text to speech and interruptions. It talks to our server over a WebSocket at `/relay`.

## Where the code is

| Now | Job | Next |
|---|---|---|
| `src/server.ts` | HTTP routes, opens `/relay` | Keep, remove `/handoff` and demo mode, check the `/relay` signature |
| `src/call/session.ts` | Runs one call | Keep the loop, let `src/game/beats.ts` drive it |
| `src/call/relay-messages.ts`, `twiml.ts`, `signature.ts` | Twilio messages, markup, request signing | Keep, add the play message |
| `src/call/silence.ts` | Nudges, then hangs up | Rewrite with no punishing hang-up |
| `src/character/llm.ts` | Streams Claude's lines | Keep, remove the old tools |
| `src/character/prompt.ts` | Dot and the residents | Rewrite for one character |
| `src/store/store.ts` | JSON file, hashed callers | Keep the hashing, cut the saved fields to CLAUDE.md rule 3 |
| `src/store/limits.ts` | Daily limits | Keep |
| `src/metrics.ts` | Time to first word | Keep |
| `src/legacy/` | Residents, accusation, tools, demo, board, SMS, summaries | Delete |

Not written yet: `src/game/`, `src/safety/`, `src/live/`, `web/`, `content/*.json`, `Dockerfile`, and the scripts `sim-call.ts`, `build-audio.ts` and `check-words.ts`.

## Known bugs to fix, each with a failing test first

- `/relay` accepts unsigned connections.
- Interrupting a reply that is still being written overwrites the previous saved reply.
- A reconnect counts as a new call and restarts the conversation.
- An interruption after a tool call can orphan the tool's result. From reading the code, this needs the last saved reply to be a tool call, which happens when a turn uses up all three tool rounds.

## Twilio facts

Read in Twilio's docs on 2026-12-24. **None of it has been tested on a live call.**

- **Voice:** a `config` message can change it mid-call. It applies to text sent afterwards.
- **Audio:** `play` takes `source`, `loop`, `preemptible` and `interruptible`. Not stated: file formats, or whether clips and speech stay in order.
- **Interruptions:** the `interrupt` message is described for speech playback. Not stated: whether one is sent when a caller interrupts a `play` clip. The opening beat depends on this.
- **Short replies:** `ignoreBackchannel` stops short acknowledgements such as "yeah" and "okay" from interrupting. Our markup turns it on, so a caller's first word might not stop the noise. It can be changed mid-call.
- **Reconnects:** `setup` carries `connectionType`, either `initial` or `reconnect`.
- **Signing:** the WebSocket handshake carries `X-Twilio-Signature`. The pages read did not say which exact URL form is signed.
- **Silence:** no event is sent. We need our own timer.

Sources: [TwiML](https://www.twilio.com/docs/voice/twiml/connect/conversationrelay), [messages](https://www.twilio.com/docs/voice/conversationrelay/websocket-messages), [changing settings mid-call](https://www.twilio.com/docs/voice/conversationrelay/dynamic-configuration), [best practices](https://www.twilio.com/docs/voice/conversationrelay/best-practices), [onboarding](https://www.twilio.com/docs/voice/conversationrelay/onboarding)
