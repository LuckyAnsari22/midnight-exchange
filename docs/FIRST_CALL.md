# First live call

**Not run yet.** The setup below comes from the [old checklist](archive/FIRST_CALL.md), which also has costs and Twilio error codes.

## Before the call

- [ ] Upgraded Twilio account. ConversationRelay does not work on a trial.
- [ ] ConversationRelay onboarding done, including the AI features addendum.
- [ ] A US number, with spend alerts on and auto-recharge off.
- [ ] `.env` filled in: `ANTHROPIC_API_KEY`, `TWILIO_AUTH_TOKEN`, `CALLER_HASH_SALT`, `PUBLIC_HOST`.
- [ ] The game works in the terminal, and `npm run sim` passes.
- [ ] The three texts in `docs/SAFETY.md` are filled in before anyone but Lucky calls. Until then a caller in distress hears a placeholder.

Start the server:

```powershell
npm start
```

In a second terminal, start a tunnel:

```powershell
cloudflared tunnel --url http://localhost:8080
```

Put the tunnel host in `PUBLIC_HOST` without `https://`, restart the server, and check that `https://<host>/health` says `"ok":true`. Set the number's voice webhook to `https://<host>/twiml`, HTTP POST.

## For calls from the web page

- [ ] Create a TwiML app with the voice address `https://<host>/twiml`, HTTP POST.
- [ ] Create a Standard API key. Restricted keys can't make tokens.
- [ ] Fill in the four browser settings in `.env`.
- [ ] Open `https://<host>/` and press "Call her". Check that she can hear you, that you can hear her, and that speaking over her works without headphones too.
- [ ] Watch the lamps during the call: they should follow yours, even while someone else is calling.
- [ ] Hang up, then press "Play your tape".

## Questions only a real call can answer

| Test | Pass | Result |
|---|---|---|
| Play a clip | It is heard clearly on a phone | |
| File formats | Our WAV plays. If not, try MP3 | |
| Listen to `noise` and `piece-2` on a phone speaker | The noise is full but not painful, and the bass can be heard | |
| Speak over the clip | It stops at once and our server gets a message | |
| Say only “hello”, “yeah” or “okay” over it | It still stops | |
| Clip, then speech, then clip | They stay in order, with no long gaps | |
| Let her finish a line | We see the real `agentSpeaking` and `tokens-played` messages. Fix `readMessage` if they differ | |
| Press a key while she speaks | She stops, and we know which messages arrive | |
| Speak over the third word of a line | `utteranceUntilInterrupt` matches what was heard | |
| Remove a clip file after starting | We know what Twilio reports | |
| Set `RACING_VOICE` to a wrong id | An `error` arrives and the call goes on in one voice | |
| Change voice mid-call | The next line uses the new voice | |
| Stay silent throughout | Nothing blames the caller or hangs up on them | |
| Drop the connection | The call resumes and counts once | |
| Time to first word | Write down `reply_ms` p50, p95 and `over_target` from `/metrics`. Twilio adds its own speech time on top, so compare with its Conversation Relay Insights page | |
