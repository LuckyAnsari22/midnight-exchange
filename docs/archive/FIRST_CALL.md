> Archived. This describes Midnight Exchange, the earlier version of this project. File paths below are from before the move.

# First live call checklist

Goal: hear Dot answer on a real phone, then test barge-in, the voice switch and memory. Steps marked (unverified) come from my reading of the docs, not from running them. Never commit `.env` or paste your auth token anywhere public.

## A. Accounts (do first, they have waiting time)
- [ ] Join the hackathon on Devpost.
- [ ] Create a Twilio account at twilio.com/try-twilio.
- [ ] Submit the credit form (name Track 2, 1-2 clear sentences). Do it by ~Dec 17. Requests are not fulfilled Dec 23 - Jan 4, and processing takes 3 business days. Finish identity verification if the follow-up email asks.
- [ ] When the code arrives: Console > Billing > Add more funds > Redeem promo code. ConversationRelay does not work on trial accounts.
- [ ] Complete ConversationRelay onboarding and accept the Predictive and Generative AI/ML Features Addendum (the TwiML reference says this is required).
- [ ] Create an Anthropic API key. Store it only in `.env`.
- [ ] Buy a US local number (about $1.15/month). Local inbound is $0.0085/min, toll-free $0.022/min. If an India-based account is blocked by a regulatory bundle, ask in the Devpost Discussions or Discord (unverified).

## B. Run the server locally
```powershell
npm install
copy .env.example .env
```
Edit `.env`:
- `ANTHROPIC_API_KEY`: your key
- `TWILIO_AUTH_TOKEN`: from the Twilio Console (needed to validate webhook signatures)
- `CALLER_HASH_SALT`: any long random string
- `PUBLIC_HOST`: filled in after step C
- keep the defaults for call length and daily limits while testing

Before using Twilio, confirm the game works in text:
```powershell
npm run chat -- +15550000001
```
Check: Dot greets you, you can ask to be patched to Abel, a clue appears in the final `[state]` line, and a second run opens with a callback.

## C. Expose the server
```powershell
npm start
```
In a second terminal, start a tunnel, for example `cloudflared tunnel --url http://localhost:8080` or `ngrok http 8080`. Copy the host (no `https://`) into `PUBLIC_HOST` in `.env`, then restart `npm start`.
- [ ] `https://<host>/health` returns `ok` in a browser.
- The host must match exactly, because Twilio's signature covers the full URL. Free tunnel URLs change on restart, so update `.env` each time.

## D. Point the number at the server
- [ ] Console > Phone Numbers > Manage > Active numbers > your number > Voice Configuration.
- [ ] "A call comes in": Webhook, `https://<host>/twiml`, HTTP POST.
- [ ] (Later) a second number with `https://<host>/twiml?demo=1` for demo mode.

## E. First call
Call from your own phone. In the server terminal, watch for `relay error` lines.

| Test | Pass looks like | If it fails |
|---|---|---|
| Answers | Dot speaks within ~2 s | 403 means a wrong `PUBLIC_HOST` or auth token. Silence plus no logs means the webhook URL is wrong |
| Barge-in | You talk over her, she stops, then answers what you said | Tune `interruptSensitivity` (low/medium/high) and `ignoreBackchannel` in `src/twilio.ts` |
| Echo | She does not interrupt herself | Try headphones. `echoPromptFiltering` is already on |
| Memory repair | After you cut her off, she only "remembers" what you heard | Check `interrupt` messages in logs |
| Patch-through | Say "put me through to Father Abel". The voice changes, same call | Watch for an `error` message after the `config` send. Try `PATCH_MODE=handoff`. Check voice names with `VOICE_ABEL` etc. |
| Clue | Abel gives his clue only if you are polite or clever; `reveal_clue` shows in state | Adjust resident prompts in `src/persona.ts` |
| Silence | Quiet for ~12 s gives a nudge, then a second, then hangup | Change `SILENCE_SECONDS` |
| Call 2 | Hang up and call again. Dot opens with a specific callback | Check `data/state.json` has your caller (hashed) |
| Latency | `https://<host>/metrics` shows p50 and p95 time to first word | Aim for under ~1 s. Try a faster model via `MODEL` |
| Limits | The call ends at the time limit | `MAX_CALL_SECONDS` |

## F. Twilio error codes (from the docs)
64101 bad TwiML parameter, 64102 can't reach your WebSocket, 64105 WebSocket dropped, 64106 unsupported voice/language combination, 64107 bad message from us (does not end the call), 64111/64112 TTS errors. See Console > Monitor > Logs.

## G. Before you call this done
- [ ] Spend alerts on in the Console; auto-recharge off.
- [ ] Ask 3-5 other people to call and watch them without helping. Write down where they get stuck and what makes them laugh.
- [ ] Note p50/p95 latency and any dropped calls for the write-up.
- [ ] Push fixes as small commits.
