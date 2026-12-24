# Screen events

**Draft. Nothing sends these yet.** One-way messages from our server to the pixel screen. The call never waits for a screen.

## Privacy

Events never carry what a caller says, their name, number, hashed number or Twilio call id. Anything not listed here must not be sent.

## Events

| `type` | Other fields | Screen shows |
|---|---|---|
| `call_started` | none | Forty lamps lit |
| `beat` | `beat`: `noise`, `reached`, `heard`, `drift`, `opinion`, `song`, `remember` or `goodbye` | The current beat |
| `lamps` | `lit`: 0 to 40 | That many lamps. 1 once the caller is heard |
| `piece` | `piece`: `drums`, `bass` or `melody` | That sound bar fills |
| `call_ended` | none | Resting screen |

```json
{ "type": "piece", "piece": "drums" }
```

## To decide

- How a screen follows one call when several run at once, without exposing a caller.
- Server-sent events or WebSocket. Server-sent events fit one-way data and need no new dependency.
- What a screen receives if it joins mid-call.
