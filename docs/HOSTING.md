# Hosting

**Not deployed yet.** The container was built, run and restarted during a simulated call on 2026-12-28. No host has run it, and no real call has reached it.

## What it needs

- **One server, never two.** Calls in progress live in its memory.
- **Always on.** A sleeping server misses the call.
- **A disk at `/data`.** Tapes and daily limits are saved there.
- **WebSockets and HTTPS.**
- **Near Virginia.** That is Twilio's default region, so replies travel less.

## Fly.io, the one I'd pick

[`fly.toml`](../fly.toml) is ready. It is cheap, runs one server with a disk, and sends your local folder. That matters because the recordings aren't on GitHub, so a host that builds from GitHub would have no sound.

Prices read on [Fly's page](https://fly.io/docs/about/pricing/) on 2026-12-28: about $3.69 a month for this size, plus $0.15 for a 1 GB disk. Traffic, Twilio and Claude cost extra. Render also works, but its disk needs a paid service.

1. Create a Fly account and install its command line tool. Fly may ask for a card.
2. Put your own app name in `fly.toml`.
3. Create the app:

```powershell
fly apps create your-app-name
```

4. Add these on the app's Secrets page in Fly's dashboard: `ANTHROPIC_API_KEY`, `TWILIO_AUTH_TOKEN`, `CALLER_HASH_SALT` (a long random text), and `PUBLIC_HOST` (`your-app-name.fly.dev`). Add `PHONE_NUMBER` and the four browser settings when you have them. Don't import the whole `.env`: a blank `NODE_ENV` in it would turn off the production checks.
5. Deploy. `--ha=false` stops Fly from starting a second server:

```powershell
fly deploy --ha=false
```

6. Open `https://your-app-name.fly.dev/health`. It should say `"ok":true`.
7. In Twilio, point the number and the TwiML app at `https://your-app-name.fly.dev/twiml`.

It refuses to start until the three texts in `docs/SAFETY.md` and every real recording are in place. The log says what is missing.

**Keep `CALLER_HASH_SALT` the same for good.** If it changes, she forgets everyone.

## Health

`/health` returns 200 when a call would work, and 503 with the reason when we are stopping or can't save. `/metrics` has reply times and how calls ended.

## Restarts

New callers hear that the line is busy. Calls get 25 seconds to finish. The rest are saved and handed back to Twilio, which tries to reconnect three times over a few seconds. The game itself isn't saved, so her story starts again from the noise. In the test our server was back 1.3 seconds after letting go. A deploy on a real host can take longer, and then the caller loses the call. So deploy when `/health` shows `"calls":0`.

## After the deadline

Entries can't change after Jan 25, 5pm PT, until winners are announced on Feb 19, and the line must stay free to call until Feb 16. Deploy the final version before Jan 22, and check credit on Twilio, Claude and the host.

## Try the container here

```powershell
docker build -t one-line .
```

```powershell
docker run --rm -p 8080:8080 -v one-line-data:/data -e NODE_ENV=test one-line
```
