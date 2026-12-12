# Midnight Exchange

A voice-first NPC for the **Twilio Voice AI Hackathon, Track 2**. Call in and reach **Dot Marlowe**, the night operator of a flooded town's last telephone exchange. She keeps a ledger of everything you tell her, catches your lies, trades gossip between callers, and only tells the truth about the night of the flood if you come back.

> Status: early scaffold. Text harness and server run locally; not yet tested on a live Twilio number.

## How it works

```
Caller -> Twilio number -> <ConversationRelay> (STT, TTS, barge-in)
                              |  WebSocket
                              v
                       Node server (src/server.ts)
                         |- state store: caller ledger, trust, shared rumours
                         |- Claude streaming + tools (record_claim, adjust_trust, seed_rumour)
                         |- guardrails: per-call timer, per-caller and global daily limits
```

- **Memory that changes behaviour:** claims, promises and trust are loaded into the system prompt on every call (`src/persona.ts`).
- **Shared world:** fictional claims become rumours that later callers hear. Callers are stored as salted hashes, never raw numbers.
- **Barge-in:** on `interrupt`, Dot's stored line is cut to what the caller actually heard.
- **Cost control:** see `src/guardrails.ts` and `.env.example`.

## Run it

```powershell
npm install
copy .env.example .env      # add ANTHROPIC_API_KEY
npm run chat -- +15550000001   # talk to Dot in the terminal; run again for "call 2"
npm test
npm run typecheck
```

For a real call: run `npm start`, expose it with a tunnel, set `PUBLIC_HOST`, and point your Twilio number's voice webhook at `https://<host>/twiml`. ConversationRelay requires an upgraded Twilio account.

## Roadmap
- [ ] Live call on a Twilio number, latency measurements
- [x] LLM-written call summaries
- [x] SMS "telegram" clue after calls (off unless `SMS_ENABLED=true`; untested against live Twilio)
- [ ] Conversation Orchestrator / Memory layer
- [ ] Browser "call" page and rumour board
- [ ] Demo video and Devpost submission

See [docs/STRATEGY.md](docs/STRATEGY.md) for the research and plan.

## License
MIT
