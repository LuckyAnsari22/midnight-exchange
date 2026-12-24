> Archived. This describes Midnight Exchange, the earlier version of this project. File paths below are from before the move.

# Twilio Voice AI Hackathon: Track 2 Strategy

Written 2026-12-12. Tags: **[V]** verified in a source I read this session, **[I]** my inference, **[U]** unverified or from background knowledge, so check before relying on it.

Your brief left `[solo/team]` and `[stack]` blank. I assumed **solo, TypeScript/Node, ~6 weeks**. Tell me if that is wrong.

---

## Executive summary

**Go with Track 2.** The prize pool is $30k. Track 2 has a $7.5k 1st prize and a $3k 2nd prize. Six $1.5k Honorable Mentions are open to any track [V]. Twilio's own Track 2 examples are an interactive-mystery hotline, an adventure host and a historical-figure line [V]. Those are the likely crowded ideas, and a D&D dungeon master already won a 2024 DEV Twilio challenge [V]. Do not build any of them.

**Pick: "Midnight Exchange".** A night-shift switchboard operator takes your call. She keeps a ledger of every caller. The town's rumours, which are fictional, are shared across callers. By call 3 she reveals something that only callers who came back can hear. It is built on ConversationRelay with your own game-state store. Conversation Orchestrator and Memory sit on top as a bonus layer.

**Do these today:**
1. Submit the $25 credit form. Twilio does not fulfil requests from Dec 23 to Jan 4, and processing takes 3 business days [V].
2. The promo credit expires Jan 25, but judging runs to Feb 16 and your line must stay live [V]. Budget about $15–20 of your own money for February [I].

**Main risks:** latency, a bad first 30 seconds, cost abuse, and unverified India-side number provisioning.

---

## 1. Hackathon intel

| Item | Finding | Tag |
|---|---|---|
| Dates | Open Dec 1, 2026. Deadline Jan 25, 5pm PT (**Jan 26, 6:30am IST**). Judging Feb 4–16. Winners Feb 19 | V |
| Eligibility | All countries except Brazil, Quebec, Crimea, Cuba, Iran, N. Korea and Russia, so India is fine. Solo or team | V |
| Participants | 3,444 at time of reading. The project gallery is not published, so I can't count Track 2 entries | V |
| Prizes | Track 1: $7.5k and $3k. Track 2: $7.5k and $3k. 6 Honorable Mentions at $1.5k. One prize per project | V |
| Judging | Stage 1 is pass/fail on theme fit and use of the required APIs. Stage 2 has 5 equal criteria. Tie-break goes to the first listed criterion, Technological Implementation | V |
| Criteria | Technological Implementation, Design, Potential Impact ("memorable experience people want to call back"), Innovation, Presentation | V |
| Judges | 12 Twilio staff: developer evangelists, product, a Field CTO and a VP of R&D. They are technical and know Twilio's stack | V |
| Required | A working phone number (or outbound trigger), a public repo with a visible open-source license, a YouTube demo under 3 minutes showing a **live** call, and a text description. An architecture diagram is optional | V |
| Hard rules | Keep the project live and free for judges until Feb 16. No edits after the deadline. Don't fake calls | V |
| Hint for Track 2 | "Improvises, remembers past conversations, never breaks character... gets better over time" | V |
| AI-judging note | The rules say judging "may utilize... automated AI-driven analysis", so write clearly and specifically | V |
| Credits | $25 per entrant. The FAQ says it covers "over 300 minutes of Voice testing". Trial accounts cannot use Conversation Relay | V |

**Past winners and what was rewarded**
- **DEV x Twilio 2024:** winners included HealthLingo (cross-language doctor/patient) and an AI dungeon master for D&D. Judging then was technology, usability, accessibility and creativity [V, from search summary; I didn't open the winner posts].
- **CodeTV "build a hotline" challenge (Nov 2025):** I found no winner list [V that I found none].
- **Gap:** I found no winner list for a ConversationRelay hotline challenge. Treat "what judges rewarded" as inference [I]. The criteria point at working end-to-end, natural-feeling calls over feature count.

**Likely saturated [I]:** generic mystery hotlines, DM/adventure hosts, historical-figure interviews, "celebrity" personas, and support bots with a persona skin. Twilio's own FAQ warns against "a phone line on a basic chatbot".

**Starter kits already show memory** [V]. The "Pat and Huey's coffee shop" sample remembers returning callers. Remembering a name is the *baseline*. You need memory that changes the game.

---

## 2. Platform deep dive

### Path comparison

| | Conversation Relay | Agent Connect (TAC) | Media Streams | SIP Trunking |
|---|---|---|---|---|
| Twilio does | STT, TTS, interruptions, turn-taking | Channel plumbing (voice, SMS) plus Orchestrator/Memory context | Raw audio only | PSTN to SIP |
| You build | A WebSocket server with a text LLM | Your agent in your cloud or framework | The whole audio pipeline | A SIP AI endpoint |
| Voice character fit | Full prompt and tool control | Good for omnichannel and memory | Best for speech-to-speech but most work | Good if using GPT-Realtime SIP |
| 6-week solo risk | Low | Medium (newer SDK) | High | Medium |

(Paths from the hackathon resources page [V]. The risk column is my judgment [I].)

**My recommendation [I]:** ConversationRelay, with `conversationConfiguration` to join the Orchestrator/Memory layer. That attribute exists in the TwiML reference [V]. You keep control of prompts, tools and latency, and you still use the Twilio Conversations suite. Twilio recommends TAC, but the rules accept either, and I found no evidence judges score TAC higher. TAC docs say its profile access is **read-only** (updates go through the Memory API or console) [V]. A game that needs to write state mid-call is simpler with your own store.

### ConversationRelay facts [V, from the TwiML reference]
- **TTS providers:** Google, Amazon, ElevenLabs. Default is ElevenLabs. Twilio recommends ElevenLabs v4 voice strings (`VOICE_ID-v4`).
- **STT providers:** Google and Deepgram (default Deepgram).
- **Interruption controls:** `interruptible`, `interruptSensitivity` (high/medium/low), `ignoreBackchannel`, `echoPromptFiltering`, and `events="speaker-events tokens-played"`. `tokens-played` tells you what was actually spoken before a barge-in, which keeps your memory accurate.
- **Turn-taking:** `turnDetection` (semantic model), `turnMinSilence`, `speechTimeout`, and Deepgram `flux`. `partialPrompts` lets you start the LLM before the turn ends.
- **Reliability:** `applicationReconnect` (default **false**). Turn it on.
- **Language:** `language`, `ttsLanguage`, `transcriptionLanguage`. The reference says a text token message can specify `lang`, which suggests per-message language switching. Test it before promising it.
- **Observability:** `intelligenceService` plugs into Conversation Intelligence. `conversationId` routes into an existing conversation.

**Gotchas I spotted in the reference [V]:**
- `profanityFilter` defaults to **true**. It will asterisk a noir or horror character's swearing. Turn it off.
- `reportInputDuringAgentSpeech` defaults to `none`. Set it if you want to hear callers talking over the character.
- `speechTimeout` defaults can add seconds of latency if you don't use turn detection. Tune it.
- Turn Detection is not PCI/HIPAA compliant. Irrelevant for a game.
- Whether the voice can change **mid-call** (for several characters) is not in what I read. Assume **one voice per call** [U].

### Costs [V unless noted]

| Item | Price |
|---|---|
| ConversationRelay | $0.07/min (voice charged separately) |
| US local inbound | $0.0085/min, $1.15/mo per number |
| US toll-free inbound | $0.022/min, $2.15/mo |
| Conversation Orchestrator | $0.0002 per 1K characters |
| Conversation Memory | $0.0028 per 1K characters generated, $0.007 per recall, $0.005 per daily active profile |
| Conversation Intelligence | $0.005 per 1K characters (Twilio operators) |

- Minimum cost is about **$0.079/min** before your LLM. $25 / 0.079 is roughly 315 minutes, which matches Twilio's "over 300 minutes" claim [I].
- Whether ElevenLabs or Deepgram costs are bundled in the $0.07 is **not confirmed** [U]. Check a real call in the console.
- LLM cost is extra. Use a fast cheap model.
- **Latency numbers:** I found no official figure in this session [U]. Measure your own time-to-first-audio and target under about 1s.

### Conversation Memory and Intelligence [V from search summaries]
- Memory keeps a **profile** per customer, matched by identifiers such as phone number.
- It stores **traits** (structured facts), **observations** and **summaries**.
- A **Recall** endpoint does semantic plus lexical search and has a relevance threshold.
- Summaries are generated automatically when a conversation ends or goes idle. There is **no mid-conversation extraction**. You can post observations yourself during a call.
- Conversation Intelligence adds transcripts and Language Operators (summaries, sentiment and similar) after or during calls.
- **What it enables:** your character opens call 2 already knowing call 1.
- Write-latency and recall-latency numbers are not published in what I read [U]. Benchmark them. Fetch recall *before* the greeting and cache it.

**India-specific [U]:** I did not verify whether an India-based Twilio account can buy a US number without a regulatory bundle. Test this on day 1. Also check calling cost: Twilio outbound to Indian mobiles is not covered here, so test through a browser client or from a US number.

---

## 3. Existing landscape

| Product | What it is | Gap |
|---|---|---|
| Operative Games ("The Operative") | AI characters you call or text on a normal phone, with a spy plot and quests | Closest competitor. It is a company platform, not a hackathon entry. Expect judges may know it [V] |
| Character.AI "Character Calls" | General voice chat with characters | No game, no shared world [V] |
| Unknown Number (Steam) | Voice-controlled heist told through phone calls | Scripted, no generative AI [V per listing] |
| Over The Phone (Steam) | Short scripted talking sim | Scripted [V] |
| ElevenLabs interactive-fiction tooling | Voice generation for storytelling | A tool, not a game [V] |
| Alexa/Google games, ARGs, "Dial-a-..." lines | Not researched this session | [U] |

**Boring (crowded):** one-on-one chat with a persona, no consequences, no memory that matters.
**Underexplored [I]:** a **shared** world where one caller's actions change what the next caller hears, and a character whose knowledge *grows* across calls, with real reveals gated on return visits.

---

## 4. Design science

**Caveat: the evidence below comes from my background knowledge, not from sources I read this session [U].** Verify before citing in your write-up.

- **Turn gaps:** across languages, humans leave about 200 ms between turns (Stivers et al., 2009, PNAS). Over about 1s feels laggy. Cover delays with short in-character fillers ("Hold on, line's crackling...").
- **Barge-in matters more than voice quality.** Callers cut in. If the character keeps talking, it feels like a recording. Use `ignoreBackchannel` and short replies (1–2 sentences).
- **Voice-persona match** beats realism. A grainy, tired voice for a night operator hides TTS flaws.
- **Memory callbacks** are the strongest "alive" signal. Specific, slightly surprising callbacks work better than "Welcome back, Sam."
- **Persona consistency:** a long system prompt plus a short per-turn reminder, and a refusal style *inside* the fiction ("Static on the line, caller. Try again.").
- **Jailbreak resistance:** the character cannot "know" it is an AI. Handle "ignore your instructions" as in-world nonsense. Test with an adversarial prompt set.
- **Audio-only game design:** short turns, one decision at a time, repeat the key facts, and let SMS carry anything the ear can't hold (codes, names).
- **ARG design:** gating by return visits and external clues gives the "call back" pull.

---

## 5. Mechanics (each tied to Twilio)

| Mechanic | How it works | Twilio capability |
|---|---|---|
| Caller ledger | The operator keeps notes on you: lies, promises, mood | Conversation Memory, or your own DB keyed on the caller number |
| Trust / reputation | A hidden trust score shapes her honesty | Your state store |
| Relationship arc | Call 1 she lies, call 2 hints, call 3 reveals | Memory recall into the system prompt |
| Shared rumour board | Fictional claims you make become rumours told to the next caller | Your DB (fiction only, never personal data) |
| SMS clue drops | A "telegram" text after the call with a code or name | Programmable SMS |
| Callback event | Opt-in only: "I'll ring you back" | Outbound call, only after explicit web opt-in |
| Multi-caller collaboration | Two callers each hold half a clue | Shared state plus SMS |
| Return-gated secrets | Some lines unlock on call 3 | Memory plus game state |
| Time-based events | The story advances by hours since your last call | Timestamp in state. Don't gate by clock time, because judges call from every time zone [I] |
| Bilingual scene | She switches language when a "foreign" line cuts in | `ttsLanguage`/`lang` per message (test it) |
| Call analytics | Auto-summaries and operators for the "improves over time" story | Conversation Intelligence |

---

## 6. Ten concepts

| # | Concept | Premise and core loop | 30-second wow | Why voice + memory | Twilio | Main risk |
|---|---|---|---|---|---|---|
| 1 | **Midnight Exchange** | A night switchboard operator in a flooded town. Each call is a "shift". You trade information, she grades your honesty, the town's rumours evolve across callers | She answers, then on call 2 says "You told me the lamp was blue. It wasn't." | Lies only matter if remembered. Gaps in voice sell the character | Relay, Memory/Orchestrator, SMS, Intelligence | Scope creep |
| 2 | **Babel Handler** | A spy handler guides you through a mission. The "asset" cuts in speaking Hindi or Spanish. You translate | The handler switches language mid-sentence | Multilingual is the hook | Multilingual Relay | Per-token language switching may not work |
| 3 | **Mochi** | A voice pet that grows into one of several personalities depending on how you treat it. Daily short calls | Mochi remembers yesterday's promise | Emotional evolution | Relay, Memory, SMS | Reads as a toy, less "game" |
| 4 | **Cold Case Switchboard** | Two or more callers each hold witnesses' fragments. SMS drops evidence | Second caller hears the first caller's clue | Multi-caller state | Relay, SMS, Memory | Needs several players to demo |
| 5 | **The Pawnbroker** | Haggle with a shady broker. Reputation changes prices | Instant haggling banter | Reputation persists | Relay, Memory | Smaller reveals |
| 6 | **Lighthouse Keeper** | A keeper on radio. Storms arrive in real time | Storm interrupts the call | Time events | Relay, SMS | Time gating hurts judges |
| 7 | **Getaway Driver** | You guide a driver through a heist under time pressure | Tires screech mid-sentence | Pressure | Relay | Little memory depth |
| 8 | **Underworld Complaints** | File a complaint with a bureaucratic demon | Comedy opener | Case file persists | Relay, Memory | One-note joke |
| 9 | **AI Dungeon Master** | Standard adventure host | Familiar | Saved campaign | Relay, Memory | **Saturated** |
| 10 | **Historical figure line** | Interview a famous person | Familiar | Little | Relay | **Saturated** |

Concepts 9 and 10 are the control group, included to show what to avoid.

---

## 7. Scoring (1–10, my subjective judgment [I])

| # | Novelty | Fun | Tech depth | Memory/evolution | Feasible in ~6 wks | Judge-demo-able | Cost under $25 | **Total /70** |
|---|---|---|---|---|---|---|---|---|
| 1 Midnight Exchange | 8 | 8 | 8 | 10 | 7 | 8 | 7 | **56** |
| 3 Mochi | 6 | 7 | 6 | 9 | 9 | 8 | 8 | **53** |
| 2 Babel Handler | 9 | 8 | 8 | 5 | 6 | 9 | 7 | **52** |
| 5 Pawnbroker | 6 | 8 | 6 | 7 | 8 | 7 | 8 | 50 |
| 8 Underworld Complaints | 7 | 8 | 5 | 6 | 8 | 8 | 8 | 50 |
| 7 Getaway Driver | 7 | 8 | 7 | 3 | 7 | 9 | 8 | 49 |
| 6 Lighthouse Keeper | 7 | 6 | 6 | 8 | 7 | 6 | 8 | 48 |
| 4 Cold Case Switchboard | 8 | 8 | 9 | 7 | 4 | 5 | 6 | 47 |
| 9 Dungeon Master | 3 | 7 | 6 | 6 | 8 | 7 | 7 | 44 |
| 10 Historical figure | 2 | 5 | 5 | 4 | 9 | 7 | 8 | 40 |

**Top 3:** Midnight Exchange, Mochi, Babel Handler.
**Final: Midnight Exchange.** If time allows, add one bilingual scene from Babel Handler as a stretch goal, but only after testing that language switching works.

---

## 8. Build plan

### Architecture (text description)
```
Caller (PSTN or browser Voice JS client)
      |
Twilio number --> TwiML <Connect><ConversationRelay url=wss://... >
      |  (STT Deepgram, TTS ElevenLabs/Google, barge-in handled by Twilio)
      v
WebSocket server (Node/TS, Fastify or ws)
   |- Session: load caller state + Memory recall BEFORE greeting
   |- LLM (streamed tokens -> Relay "text" messages)
   |- Tools: record_lie, update_trust, add_rumour, send_sms_clue
   |- Guardrails: rate limit, per-call timer, spend cap
   v
State store (SQLite/Postgres): callers, ledger, rumours, usage
   |
Conversation Orchestrator + Memory (via conversationConfiguration): summaries/observations
Twilio SMS: post-call "telegram" clue
Web page: try-it page (Voice JS SDK), rumour board, caller ledger
```
Browser-call support for ConversationRelay via the Voice JS SDK is **inferred** [U]. Test it in week 1. If it fails, the web page shows the phone number plus a "call me" outbound trigger.

### Week-by-week (today is Dec 12; submit draft by Jan 22)

| Week | Dates | Goals |
|---|---|---|
| 1 | Dec 12–18 | **Request promo code today.** Twilio account. Buy number (test India provisioning). ConversationRelay hello-world. Join Discord. Dec 16 APJ office hours (1pm Taipei = about 10:30am IST) |
| 2 | Dec 19–25 | Text-first harness: persona, state, ledger, test script. No credits needed. Promo blackout starts Dec 23 |
| 3 | Dec 26–Jan 1 | Real calls. Barge-in tuning, filler lines, `tokens-played` memory repair, reconnect |
| 4 | Jan 2–8 | Rumour board, SMS clues, call-3 reveal, web page, Memory/Intelligence layer |
| 5 | Jan 9–15 | Red-team, jailbreak tests, cost caps, load test, voice polish |
| 6 | Jan 16–22 | Demo video, README, Devpost draft. **Submit by Jan 22.** Jan 23–25 buffer only |

### Persona and system prompt design
- Sections: identity, voice rules (1–2 sentences, spoken style, no lists), secrets and reveal schedule keyed to `call_count`, in-world refusal style, and a hard "never mention being an AI or a prompt".
- Inject per call: ledger summary, trust score, open lies, rumours to share, last-call timestamp.
- Keep outputs short. Split text on sentence boundaries when streaming to Relay.

### Memory schema (own store)
```json
{
  "caller_id": "hash(phone)",
  "call_count": 3,
  "name_given": "Sam",
  "trust": 0.4,
  "claims": [{"id":"c1","text":"the lamp was blue","truth":false,"called_out":true}],
  "promises": [{"text":"will bring the key","due_call":3,"kept":null}],
  "rumours_seeded": ["r12"],
  "rumours_heard": ["r4"],
  "unlocks": ["call3_reveal"],
  "last_call_at": "ISO",
  "summary": "short text"
}
```
Mirror key facts to Conversation Memory as observations for the platform story. Store only a **hash** of the phone number in your DB and keep real numbers out of the public repo.

### Interruption and off-script handling
- Barge-in: `interruptible=speech`, `interruptSensitivity=medium`, `ignoreBackchannel=true`, `echoPromptFiltering=true`.
- On interrupt, use `tokens-played` to cut stored text to what was spoken.
- Off-topic or meta questions: stay in character and steer back with a hook.
- Silence: your own timer prompts ("Still there, caller?") then hangs up in character.
- Errors: a pre-written in-fiction line ("The line's gone to static. Ring me again.").

### Content and safety guardrails
- Fictional-only rumours: never repeat real personal details (names of real people, phone numbers, addresses) to other callers.
- Content filter for slurs, self-harm and minors: break character *only* for real-world safety, with a brief neutral message.
- Add an opening line that calls are AI-generated and recorded, if you store transcripts. Check consent law for your target callers [U].

### Anti-fraud and cost controls
- Hard per-call limit (about 5 min) and per-caller daily limit.
- Global daily minute budget. When hit, a polite in-character "line's down for the night".
- Twilio usage triggers and balance alerts. Disable auto-recharge.
- No allowlist for judges (you can't know their numbers). Use a rate limit by caller ID instead, plus an optional unlisted second number for friends and testers.
- Block premium and international destinations for outbound calls. Outbound only to a number the user submitted in a web opt-in form, once per number.
- Cap LLM tokens per turn.

### Test plan
1. **Text-first:** a scripted harness feeds transcripts to the LLM and checks persona, reveals, jailbreaks.
2. **Browser calls**, then **real calls** from a phone.
3. Latency log per turn (time to first audio).
4. Adversarial callers: silence, shouting, talking over her, foreign language, jailbreaks, spam hang-ups.
5. Soak test: 30 calls in a row on the budget cap.

### Fallbacks
| Risk | Fallback |
|---|---|
| ElevenLabs latency or outage | Switch `ttsProvider` to Google Chirp3-HD |
| Memory service slow | Own store is the source of truth |
| Browser calling fails | Phone number plus outbound "call me" form |
| Credit runs out | Daily cap, then in-character "closed" message |
| India number provisioning fails | Use a teammate or support request. Check by Dec 16 |
| Language switching fails | Drop bilingual scene |

---

## 9. Submission

### 3-minute demo script (live calls only; show a live call by 0:15)
| Time | Content |
|---|---|
| 0:00–0:15 | Phone rings. The operator answers on speaker: unscripted, caller interrupts her |
| 0:15–0:50 | Call 1: caller lies about a lamp. She notes it. SMS "telegram" arrives |
| 0:50–1:40 | Call 2: she calls the lie back by detail. Caller barges in mid-sentence. She recovers |
| 1:40–2:20 | Call 3: the reveal only a returning caller hears. Show the rumour board changing for a second caller |
| 2:20–2:45 | 20-second architecture diagram: Twilio number, ConversationRelay, your server, Memory, SMS |
| 2:45–3:00 | Number on screen, "call it now" |

### Browser try-it page
Big "Call the Exchange" button (Voice JS SDK), the phone number, a 3-line "how to play", the live rumour board, an opt-in form for the callback. Include any login details in the Devpost testing field.

### Devpost text outline
1. One-sentence pitch. 2. Who it's for. 3. What happens on a call. 4. Why memory changes the game. 5. How Twilio is used (Relay settings, Memory/Orchestrator, SMS, Intelligence). 6. Interruption and latency handling. 7. Safety and cost controls. 8. What was built during the hackathon. 9. Try it.

### Repo and README outline
Title and demo link; open-source license visible in About (MIT or Apache-2.0); quickstart; architecture diagram; env vars (`.env.example`, no secrets); persona prompt files; state schema; test harness; cost and safety section; credits.

### Checklist
- [ ] Registered on Devpost
- [ ] Promo code form submitted (by Dec 17 to beat the blackout; hard deadline Jan 22)
- [ ] Number live, tested from a non-owner phone
- [ ] Repo public, license visible, no secrets in history
- [ ] Video under 3:00, public on YouTube, English, no copyrighted music, real calls
- [ ] Text description, testing instructions, phone number in the form
- [ ] Architecture diagram attached
- [ ] Balance topped up to last through Feb 16
- [ ] Spend alerts and caps on
- [ ] Draft saved Jan 22; final submitted before **Jan 26, 6:30am IST**
- [ ] No changes after the deadline until Feb 19

---

## 10. Red team: why a skeptical judge would reject it

1. "It's another mystery hotline." Twilio listed mystery hotlines as an example.
2. "The memory is a database lookup, not intelligence."
3. "I called once and got a generic opener. Where is the game?"
4. "Latency hit 2 seconds twice."
5. "The line was down or hit its cap when I called."
6. "Tone is gimmicky. Is the call really different from a chatbot with a voice?"
7. "I can't tell what Twilio did versus what the LLM did."

**Fixes**
1. Lead the pitch with **return-gated reveals and the shared rumour board**, not "mystery". Never say "hotline".
2. Show memory *changing behaviour*: she refuses to trust you, withholds the secret, or corrects you. Show the ledger on screen.
3. Make the **first call** complete on its own in about 90 seconds: a hook, a decision, an SMS payoff. Add a "demo mode" call that seeds a returning-caller state so judges can hear call 3 immediately. Disclose this in the write-up.
4. Pre-warm the LLM and cache recall. Use filler lines. Log and publish your median latency honestly.
5. Reserve a judge budget (a separate number or a daily quota), check balance daily through Feb 16.
6. Use the interruption controls and `tokens-played`, and name them in the write-up.
7. Make the architecture diagram explicit about which Twilio piece does what.

---

## Confidence

| Area | Confidence |
|---|---|
| Rules, dates, prizes, criteria | High (read directly on Devpost) |
| ConversationRelay attributes and pricing | High (Twilio docs and pricing page) |
| Memory/Orchestrator behaviour | Medium (search summaries, I did not read the full docs) |
| Past winners | Low (one 2024 result, no list for Relay-era challenges) |
| Landscape | Medium |
| Design science | Low–Medium (background knowledge, unsourced here) |
| Latency, India provisioning, per-message voice change, browser Relay calls | **Unverified** |
| Scores | My judgment, not data |

## Sources
- Hackathon: [Overview](https://twilio.devpost.com/), [Rules](https://twilio.devpost.com/rules), [FAQs](https://twilio.devpost.com/details/faqs), [Resources](https://twilio.devpost.com/resources), [Gallery (empty)](https://twilio.devpost.com/project-gallery)
- Twilio: [ConversationRelay TwiML reference](https://www.twilio.com/docs/voice/twiml/connect/conversationrelay), [Conversations pricing](https://www.twilio.com/en-us/products/conversational-ai/pricing), [US voice pricing](https://www.twilio.com/voice/pricing/us), [TAC overview](https://www.twilio.com/docs/conversations/agent-connect/overview), [TAC core concepts](https://www.twilio.com/docs/conversations/agent-connect/core-concepts), [Conversation Memory docs](https://www.twilio.com/docs/conversations/memory), [Memory concepts](https://www.twilio.com/docs/conversations/memory/conversation-memory-concepts)
- Past challenges: [DEV Twilio Challenge](https://dev.to/challenges/twilio), [DEV winners](https://dev.to/devteam/congrats-to-the-twilio-challenge-winners-2b1n), [CodeTV hotline challenge](https://codetv.dev/blog/web-dev-challenge-hackathon-s2e11-code-powered-phone-hotline)
- Landscape: [Operative Games (PocketGamer.biz)](https://www.pocketgamer.biz/flipping-the-script-how-operative-games-is-reinventing-interactive-storytelling-with-ai), [Character.AI Calls (GamesBeat)](https://gamesbeat.com/characterai-voice-chat-character-calls/), [Unknown Number (Steam)](https://store.steampowered.com/app/1533720)
- Background knowledge, not fetched: Stivers et al. 2009 on turn-taking gaps
