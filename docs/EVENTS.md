# Screen events

One-way messages from our server to the pixel screen. `src/game/beats.ts` creates them. Browsers get them as server-sent events from `GET /live`. The front page follows its own call. The screen at `/board/` is being drawn and doesn't listen yet. To see the events, open `/live`, or run the terminal chat with `--screen`. The call never waits for a screen.

## Privacy

No caller words, ever. `room` shows that some caller has finished calls before, never who. Also never their name, number, hashed number, Twilio id, the small thing, or whether they remembered it. The screen is not told about distress, silence, or why a call ended. A test checks that events contain only the fields below.

## Every event

| Field | Type | Meaning |
|---|---|---|
| `v` | number | Version of this contract, now `1`. A screen ignores versions it doesn't know |
| `call` | string | Random code for this call, never derived from the caller or Twilio. A web page chooses its own, so it can follow its own call |
| `seq` | number | 0, 1, 2 and so on within a call. A gap means the screen missed something |
| `type` | string | One of the types below |

```json
{ "v": 1, "call": "k3f9", "seq": 5, "type": "piece", "piece": "drums" }
```

## Types

| `type` | Extra field | When | Screen shows |
|---|---|---|---|
| `ring` | | The call starts | The phone rings |
| `room` | `tapes`: 0 to 12 | Straight after `ring` | That many tapes on the shelf, and one more thing in the room for each |
| `lamps` | `lit`: 0 to 40 | The noise changes: 40 at the start, 1 when she is reached, 8 when she drifts, 1 when she admits it | That many lamps lit |
| `reached` | | The noise ends | She looks up |
| `drift` | | Her mind wanders | She looks away |
| `piece` | `piece`: `drums`, `bass` or `melody` | A piece is won | That sound bar fills |
| `song` | | The whole tune starts | All three bars play |
| `tape` | `tape`: four characters, `0` to `9` or `a` to `f` | Straight after `song` | This caller's own arrangement. `/tape/<id>` plays it, and `/tape/<id>.json` is the data |
| `remember` | | She asks about the small thing | She waits |
| `goodbye` | | The farewell, or the caller hung up | Resting screen |

## Order

A full call sends:

`ring`, `room`, `lamps` 40, `reached`, `lamps` 1, `piece` drums, `drift`, `lamps` 8, `lamps` 1, `piece` bass, `piece` melody, `song`, `tape`, `remember`, `goodbye`

- A caller can hang up at any point, so `goodbye` can follow anything.
- When a call runs very late, the missing pieces arrive together just before `song`.
- There may be no `goodbye` if our server stops, so a screen should rest after five quiet minutes.

## To decide

- Which call the big screen follows when several run at once. The web page follows its own.
- Server-sent events or WebSocket. Server-sent events fit one-way data and need no new dependency.
- What a screen receives if it joins mid-call.
