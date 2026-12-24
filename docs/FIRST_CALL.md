# First live call

**Not run yet.** The setup below comes from the [old checklist](archive/FIRST_CALL.md), which also has costs and Twilio error codes.

## Before the call

- [ ] Upgraded Twilio account. ConversationRelay does not work on a trial.
- [ ] ConversationRelay onboarding done, including the AI features addendum.
- [ ] A US number, with spend alerts on and auto-recharge off.
- [ ] `.env` filled in: `ANTHROPIC_API_KEY`, `TWILIO_AUTH_TOKEN`, `CALLER_HASH_SALT`, `PUBLIC_HOST`.
- [ ] The game works in the terminal.

Start the server:

```powershell
npm start
```

In a second terminal, start a tunnel:

```powershell
cloudflared tunnel --url http://localhost:8080
```

Put the tunnel host in `PUBLIC_HOST` without `https://`, restart the server, and check that `https://<host>/health` says `ok`. Set the number's voice webhook to `https://<host>/twiml`, HTTP POST.

## Questions only a real call can answer

| Test | Pass | Result |
|---|---|---|
| Play a clip | It is heard clearly on a phone | |
| File formats | We know which ones work | |
| Speak over the clip | It stops at once and our server gets a message | |
| Say only “hello”, “yeah” or “okay” over it | It still stops | |
| Clip, then speech, then clip | They stay in order | |
| Change voice mid-call | The next line uses the new voice | |
| Stay silent throughout | Nothing blames the caller or hangs up on them | |
| Drop the connection | The call resumes and counts once | |
| Time to first word | Write down p50 and p95 from `/metrics` | |
