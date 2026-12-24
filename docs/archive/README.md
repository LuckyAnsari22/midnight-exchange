> Archived. This describes Midnight Exchange, the earlier version of this project. File paths below are from before the move.

# Midnight Exchange

A voice-first NPC for the **Twilio Voice AI Hackathon, Track 2**. Call the last telephone exchange of a flooded town. **Dot Marlowe**, the night operator, patches you through to other residents (different voices, same call) so you can work out who cut the line on the night of the flood. She keeps a ledger of what you say, catches your lies and trades gossip between callers. Gather two clues, then accuse. See [docs/DESIGN.md](DESIGN.md).

> Status: playable in the text harness. **Not yet tested on a live Twilio number**, so the voice handoff is unverified. See the risk table in DESIGN.md.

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
- **Patch-through:** Dot ends the relay session with `handoffData`; Twilio calls `/handoff`, which returns TwiML with a different `voice`.
- **Demo mode:** point a second number's webhook at `/twiml?demo=1` to start callers on call 3 with two clues. Disclosed here on purpose; the normal number plays the full game.
- **Case board:** `GET /` shows rumours and case tallies, never caller data.
- **Cost control:** see `src/guardrails.ts` and `.env.example`.

## Run it

```powershell
npm install
copy .env.example .env      # add ANTHROPIC_API_KEY
npm run chat -- +15550000001          # play in the terminal; run again for "call 2"
npm run chat -- +15550000001 --demo   # start on call 3 with two clues
npm test
npm run typecheck
```

For a real call: run `npm start`, expose it with a tunnel, set `PUBLIC_HOST`, and point your Twilio number's voice webhook at `https://<host>/twiml`. ConversationRelay requires an upgraded Twilio account.

## Roadmap
See the checklist in [docs/DESIGN.md](DESIGN.md).

See [docs/STRATEGY.md](STRATEGY.md) for the research and plan.

## License
MIT
