# First live call

**Not run yet.** Do the parts in order. The first call is from your browser, so you can hear her before you buy a phone number. Twilio's steps and prices were read on its own pages on 2027-01-01. Its menus move, so use the Console's search box if one isn't where this says.

**Only you should call until `docs/SAFETY.md` is filled in.** Don't share the address or the number. Until then, a caller in distress would hear a placeholder.

**Never paste a key or token into a chat, a screenshot or GitHub.** They go only in `.env`, which Git ignores.

## 1. Twilio account

- [ ] Sign in to the [Twilio Console](https://1console.twilio.com/) and **upgrade** the account. Trial accounts [block ConversationRelay](https://www.twilio.com/docs/usage/trials/try-out-voice), but [30 free units of it](https://www.twilio.com/docs/usage/trials) come with the upgrade. It is priced by the minute, so that should be about 30 minutes.
- [ ] Turn **auto-recharge off** and set a **spending alert**.
- [ ] Go to **Communications > Voice > Settings > Privacy & Security**. Read the AI/ML features addendum and, if you agree, accept it and press **Save**. ConversationRelay won't run without it.
- [ ] If you asked for hackathon credit, add the code when it comes. By your notes, no codes go out until after Jan 4.

## 2. A public address for your computer

Twilio has to reach the server on your computer. Use ngrok: its free plan gives you one address that stays the same. Don't use a `cloudflared` quick tunnel, because it can't carry the live events that move the lamps.

- [ ] Make a free [ngrok](https://ngrok.com/download/windows) account and install ngrok. Its page recommends the Microsoft Store.
- [ ] Run the `ngrok config add-authtoken` command that your ngrok dashboard shows you.
- [ ] Copy your **dev domain** from the dashboard. It looks like `your-name.ngrok-free.app`.

Below, `<host>` means that domain, without `https://`.

## 3. Twilio pieces for a browser call

- [ ] **Builder tools > TwiML host & config > TwiML apps**: create an app. Set its Voice URL to `https://<host>/twiml`, method **POST**. Keep its SID, which starts with `AP`.
- [ ] **Settings > Account settings > API keys & auth tokens**: create a **Standard** key. Restricted keys can't make call tokens. Its SID starts with `SK`. The secret is shown only once.
- [ ] On the same page, find your **Account SID**, which starts with `AC`, and your **Auth Token**.

## 4. Settings

Make your settings file, if you don't have one:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Make a random salt:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Open the file:

```powershell
notepad .env
```

- [ ] Fill in these, and leave the rest as they are:

| Setting | What goes in |
|---|---|
| `ANTHROPIC_API_KEY` | A key from the Claude Console. That account needs credit |
| `PUBLIC_HOST` | `<host>`, with no `https://` and no `/` |
| `CALLER_HASH_SALT` | The random salt. Never change it later, or she forgets everyone |
| `TWILIO_AUTH_TOKEN` | Your Auth Token |
| `TWILIO_ACCOUNT_SID` | Starts with `AC` |
| `TWILIO_API_KEY` | The key's SID, which starts with `SK` |
| `TWILIO_API_SECRET` | The key's secret |
| `TWILIO_APP_SID` | Starts with `AP` |

Leave `NODE_ENV` empty for now. `production` refuses to start until the safety texts and recordings exist.

## 5. Check before you call

- [ ] Make the placeholder sounds, if `assets/audio/built` has none. This needs ffmpeg:

```powershell
npm run audio
```

- [ ] Start the server, and leave it running:

```powershell
npm start
```

- [ ] In a second terminal, open the tunnel, and leave it running:

```powershell
ngrok http 8080
```

- [ ] In a third terminal, run these three, with your own address in place of `<host>`:

```powershell
curl.exe -s https://<host>/health
```

It should say `"ok":true`.

```powershell
curl.exe -s https://<host>/call-info
```

It should say `"browser":true`. If it says `false`, one of the four browser settings is missing.

```powershell
curl.exe -s -d "From=test" https://<host>/twiml
```

It should say `bad signature`. That's good: strangers can't start calls on your account. If you see `<Response>` instead, stop, because `TWILIO_AUTH_TOKEN` is empty.

## 6. First call, from your browser

- [ ] Put headphones on, open `https://<host>/` and get past ngrok's warning page.
- [ ] Press **Call her** and allow the microphone.
- [ ] Say anything while the noise plays. It should stop.
- [ ] Play the whole call through. Check that the lamps follow it.
- [ ] Press **Play your tape**.
- [ ] Open `https://<host>/metrics` and write down `reply_ms`.

**What isn't a fault:** the sounds are placeholder tones. Where one of your lines is missing, she reads the gap out loud, starting with "TODO LUCKY".

## 7. Second call, from a phone

- [ ] Buy a **US local number** with Voice. It is $1.15 a month, and Twilio says the first month is free after you upgrade.
- [ ] In the number's voice settings, set "A call comes in" to a **webhook**, `https://<host>/twiml`, method **POST**.
- [ ] Put the number in `.env` as `PHONE_NUMBER`, like `+15551234567`, and restart the server.
- [ ] Check what your phone company charges to call the US, then call the number.

## What a call costs

After the free units, Twilio charges $0.07 a minute for ConversationRelay, plus $0.0040 a minute from a browser or $0.0085 from a phone ([prices](https://www.twilio.com/en-us/voice/pricing/us)). A four-minute call is about $0.30 to $0.32. Claude costs extra, and so does your phone company if you call from India.

The server stops taking calls after 120 minutes in a day, allows 6 calls a day from each caller, and ends a call at 5 minutes.

## If something goes wrong

Look at the server's terminal first, then at Twilio's error logs in the Console.

| What you see or hear | Likely cause |
|---|---|
| "Something went wrong on our side" | The connection failed. The server prints `call failed:` and Twilio's code |
| Code 64101 | A setting in our call markup was refused, such as the voice |
| Code 64102 | Twilio couldn't open the WebSocket. Check that the server and ngrok are both running, and `PUBLIC_HOST` |
| Code 95250 | The AI/ML addendum isn't accepted. Go back to part 1 |
| Twilio reports a 403 from `/twiml` | The Auth Token is wrong, or `PUBLIC_HOST` isn't exactly the address Twilio calls |
| The page says calling isn't set up | One of the four browser settings is missing |
| The page says the call didn't go through | The API key, secret or TwiML app doesn't match the account |
| `llm error 401` | The Claude key is wrong. She still speaks, with fixed lines |
| "That's all the calls for today" or "The line is resting" | You have used the day's calls. Raise `MAX_CALLS_PER_CALLER_PER_DAY` and restart |

When you finish, stop ngrok and the server with Ctrl+C. Nobody can call while they are off.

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
