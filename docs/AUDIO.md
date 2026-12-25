# Audio

`npm run audio` turns the recordings into the clips a caller hears. Missing recordings become plain tones, so everything can be tested now.

## Install ffmpeg on Windows

Open PowerShell **as administrator**, then:

```powershell
choco install ffmpeg -y
```

With winget instead of Chocolatey, use `winget install Gyan.FFmpeg`. Open a new terminal afterwards. If you unpacked ffmpeg yourself, set `FFMPEG` to the full path of `ffmpeg.exe`.

## Recordings

| Put here | What |
|---|---|
| `assets/audio/raw/murmurs/` | Your 40 murmurs, any names, a few seconds each. Ordinary phone and errand chatter, never a voice telling anyone what to do |
| `assets/audio/raw/` | Dad's `drums`, `bass` and `melody`, all the same length, 20 to 25 seconds |

Any format ffmpeg reads is fine, including `.m4a` from a phone. **None of this audio goes to GitHub**: the repo is public, and [LICENSE-AUDIO.md](../assets/audio/LICENSE-AUDIO.md) has no written permission yet. Keep a backup.

## Clips

| File | What | When it plays |
|---|---|---|
| `noise` | 9 seconds, from one murmur to all 40 | The start of the call |
| `piece-1` | The first 6 seconds of the drums | The caller wins the drums |
| `piece-2` | The first 6 seconds of drums and bass | The caller wins the bass |
| `song` | Everything, 20 to 25 seconds, fading to silence | The caller wins the melody |
| `click` | A soft tick, made by the script | On the screen, when a lamp goes quiet. Not on the call |

The build stops and replaces nothing if a peak goes above -3 dB, a clip doesn't end in silence, one moment of the noise is far louder than the full crowd, or dad's parts differ in length. It can't tell if something is pleasant. Only listening can.

## How it sounds on a phone

A phone line keeps roughly 300 to 3400 Hz. `assets/audio/preview/` holds each clip with only that band and the coding phone calls use. Listen on a phone speaker, not headphones.

The script compares dad's bass before and after, and says if it disappears. The limits are rules of thumb, so also compare `piece-1.phone.wav` with `piece-2.phone.wav`: if they sound the same, the bass is gone. The fix is a version with more midrange, such as the same notes an octave up.

## Before shipping

```powershell
npm run audio -- --check
```

This fails if a clip is missing, is a placeholder, or was not made by the script. In production the server also refuses to start with a placeholder. A missing clip is allowed there, because she has a line for it.

## Formats Twilio accepts

Read on 2026-12-25. **Not tested on a live call.** The page for ConversationRelay's `play` message names no formats. Twilio's [`<Play>` page](https://www.twilio.com/docs/voice/twiml/play) lists MP3, WAV, AIFF, GSM and μ-law. We assume both take the same.

We serve 8 kHz, 16-bit, mono WAV as `audio/wav`. Twilio converts everything to phone quality anyway, and says files that lose nothing convert better than MP3. A wrong or missing type gives [error 12300](https://www.twilio.com/docs/api/errors/12300). Twilio may keep a copy, so we send an `ETag` and `Cache-Control: no-cache`, which make it ask if a file has changed.
