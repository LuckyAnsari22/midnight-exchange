<!-- Lucky's plan, saved word for word; only the Markdown formatting was added. It is the source of truth.
Decisions made since:
- 2026-12-25: eight beats, not five (noise, reached, heard, drift, opinion, song, remember, goodbye).
- 2026-12-25: save both the tape id and the song progress (see CLAUDE.md rule 3).
- 2026-12-25: a tape is the caller's copy of the song. Its id stands for the song they rebuilt and contains no caller words.
- 2026-12-25: the character is "she". The plan below still says "he".
- 2026-12-28: two additions, still with no score, no failing and no streaks:
  - Your tape. Every caller leaves with their own arrangement of the song. Code picks it from how and when they brought each part back, never from their words. No arrangement is better than another.
  - Her room remembers. Each finished call puts its tape on her shelf and adds one thing to her room. The things come from Lucky.
- 2026-12-30: "The problem" below was added, with students as the audience. It draws on Smart India Hackathon statements SIH25092 (student mental health), 26003 (memory games) and 26097 (voice assistant). The entry is still Twilio Track 2.
-->
# One Line at a Time: verdict and research prompts

Dec 24, 2026 · @Lucky Ansari

## The problem

**When your mind is too loud to listen, nobody can tell, and it's hard to say so.**

In [five studies with 1,225 people](https://www.hks.harvard.edu/publications/conveying-and-detecting-listening-during-live-conversation), listeners' minds wandered 24% of the time, and speakers often believed they were being heard. In India, only [41% of people aged 15 to 24](https://www.unicef.org/india/press-releases/unicef-report-spotlights-mental-health-impact-covid-19-children-and-young-people) said it's good to seek support for mental health problems, against an average of 83% across 21 countries (UNICEF and Gallup, 2021).

**The challenge:** let a student feel a crowded mind from the inside, and practise bringing someone back kindly, in one ordinary phone call. No app, no score, no diagnosis, and we never save what they say. (Twilio, its speech service and Claude handle the words to run the call, under their own terms.)

**Our answer:** she drifts, she admits it, and you bring her back. Each time, a piece of a lost song returns.

Don't claim the call reduces anxiety or teaches listening. Nothing here has tested that. The first study was read as an abstract only.

## Verdict

Build One Line at a Time, but drop the switchboard operator and the residents. Make the person on the phone the one who can’t listen.

The switchboard is taken. A public GitHub search on Dec 24 found at least five switchboard entries. One of them, Night Desk, is almost the same game as Midnight Exchange: a night operator, patch-through to characters with different voices, clues, an accusation and a live board.

The usual phone character listens perfectly. Yours drifts, because you do. He races through his thoughts, misses what you said, admits it, and asks you to say it again. The caller interrupts to bring him back, and together they find the song he can’t remember.

Three reasons this is stronger:
- It is your real life. “I was nodding and I didn’t hear any of that” is a line only someone who has lived it would write.
- It makes the technology the point. Interrupting him stops the noise, so a judge feels Twilio’s interruption handling in the first 15 seconds.
- It is less to build. One main character, not four.

The main risk is that a judge thinks the agent is broken. He must always own the drift out loud, and he must drift only at planned moments.

Searches for ConversationRelay projects about anxiety, overthinking, listening or songs returned nothing. That covers public repos with those words in their name or description only, so private entries are invisible.

## The three-minute call

The caller wins back one song in three pieces. Nobody can fail, and no answer is wrong. The lines below are placeholders: replace each one with something you have actually said.

| Time | What the caller hears | From your life | Twilio feature |
|---|---|---|---|
| 0:00 | Forty overlapping murmurs, all recorded in your own voice, then him talking too fast | Forty thoughts at once | play audio |
| 0:10 | The caller says anything. Everything stops. “Oh. You stopped it. Who’s this?” | Someone reaching you | Interruption |
| 0:30 | He asks the caller to hold on to one small thing for him, such as switching off the stove | Forgetting basic tasks | Call memory |
| 0:45 | “What did you hear me say, before?” Any answer earns the drums | Being heard | Speech to text, Claude |
| 1:15 | Another thought cuts in. He misses the caller’s reply: “Sorry. I was nodding. Say it again?” The bass joins | Hearing without taking it in | Voice change with config |
| 1:50 | “I never know what I think. What do you think?” He waits. Any honest view earns the melody | No opinion to give | Turn-taking, silence timer |
| 2:20 | The whole tune plays. “That’s it. My dad made that.” | Your father the DJ, the song you can’t remember | play audio |
| 2:45 | “What was the small thing?” If the caller forgot: “Me too. That’s why I wrote it down.” | Forgetting, without shame | Call memory |

The pixel screen shows the same call: forty lit lamps, all but one going dark when the caller speaks, and three sound bars filling as the pieces arrive. The call must work with no screen at all.

The murmurs should be ordinary phone and errand chatter, never a voice telling anyone what to do. That keeps it from sounding like a portrayal of hearing voices.

## Answers already found

### Closest rivals

| Project | What it does | How yours must differ |
|---|---|---|
| Night Desk | 1952 hotel switchboard, five guests with their own voices, name the thief | No operator, no patch-through, no mystery |
| Crossed Line | Two strangers plot; cutting in is the core mechanic | Interrupting is an act of care here, not a way to catch a lie |
| First Ring | Calm a panicking caller as a 911 dispatcher. Already has a live number and demo video | No crisis, no grading, a personal story |
| Midnight Barista | A pianist recommends pieces that suit your story | The tune is original and is rebuilt during the call |

Outside the hackathon, Switchboard came out on Steam in April 2026. First Ring is the one to study: it gives judges a page that maps each criterion to where they can see it, and a way to take the call in a browser.

### What you can say about anxiety

- Safe: “Research links higher anxiety with weaker control of attention.” A meta-analysis of 58 studies with 8,292 people found a clear average difference between high- and low-anxiety groups.
- Safe: “In one experiment, people who worry a lot had less mental room to spare while worrying.” (study)
- Say as your own experience: “It feels like 40 thoughts in a second.”
- Don’t say: that the game treats or reduces anxiety, that anxiety causes forgetting in everyone, or that coders who stay indoors have a condition.

Both studies were read as abstracts only. Open them before quoting.

### Twilio

- Voice changes mid-call are documented. A new voice applies to the next text sent, not to text already sent, so your code doesn’t need to guess when speech ends. (guide)
- Recorded audio is supported through a play message, which can be marked interruptible. The page lists no file formats or delay figures, so test both. (reference)
- Silence is yours to handle. Twilio sends nothing when a caller says nothing. (best practices)
- US numbers need no compliance registration, unlike other countries. That removes the main worry about buying one from India, though only a real purchase proves it. (phone number docs)
- Not found: whether ConversationRelay accepts a cloned voice. Plan on a stock voice for him and your real recordings for the murmurs.

### Rules that affect this version

- The five criteria weigh the same. Ties go to the higher score in Technological Implementation first.
- The video can’t use copyrighted music without permission, so your dad’s tune must be fully his own, with no samples.
- Twilio may use your name and voice for promotion for three years after the hackathon. Decide now what you are happy to have public. (official rules)

### Helplines

India: Tele MANAS, 14416, free and open 24 hours (government notice). The US number still needs checking; prompt 7 covers it.

## The code

Keep the phone plumbing and replace the story. All 19 tests pass and the typecheck is clean on the current GitHub version. Nothing has run on a live call.

| Keep | Rewrite | Delete |
|---|---|---|
| server.ts call loop, twilio.ts, llm.ts | persona.ts: one character, five beats | residents.ts as four characters |
| guardrails.ts, metrics.ts | game.ts: three song pieces, no fail state | Accusation, endings, trust score |
| Hashed caller numbers in state.ts | board.ts: live pixel board | sms.ts, shared rumours |
| The terminal test script | summary.ts: store only the small thing and the song progress | Demo mode; every call now reaches the ending |

### Problems beyond the five known bugs

1. Private things could leak between callers. seed_rumour passes what one caller says to the next, and the public board prints it. In a game about anxiety, that must go first.
2. Only Dot handles distress. The residents’ prompt has no instruction for a caller who is struggling.
3. Dot denies being an AI. Her prompt tells her to treat the question as static. A character who invites personal talk should answer honestly when asked, then carry on.
4. The game punishes silence. After two quiet stretches the character hangs up, one of them saying “to hell with it”. That contradicts the whole idea.
5. An interruption can break the rest of the call. If the last saved reply is a tool call, the interrupt code replaces it with plain text and leaves its result orphaned. Claude’s API should reject every later turn. This comes from reading the code, so write a test that proves it.

### The five known bugs

Fix three: the unsigned /relay connection, the interrupted reply that overwrites the previous one, and the reconnect counted as a new call. The other two, both about patch-through, disappear with the residents.

## Research prompts

Paste the context block first in a new chat, then one prompt at a time. Prompts 1 to 3 can still change the idea, so run them before writing code.

```text
I'm Lucky, 19, a solo developer in India. I'm building "One Line at a Time" for the Twilio Voice AI Hackathon, Track 2 (Voice-First NPC). Deadline: Jan 25, 2027, 5pm PT.

The idea: you phone a character whose head is as crowded as mine. He races through his thoughts and misses what you say, then admits it. You interrupt to bring him back. By staying with one thing at a time, the two of you rebuild a song he can't remember, in three pieces: drums, bass, melody. My father, a DJ, makes the tune. A pixel screen shows 40 lamps going quiet as the call goes on, but the call works without it. Nobody can fail.

It comes from my life: severe anxiety as a child, constant overthinking now. It is a story game, not therapy.

Stack: Twilio ConversationRelay, Node and TypeScript, Claude. Code: github.com/LuckyAnsari22/midnight-exchange

Rules for you: separate verified facts from guesses, link every source, say what you couldn't find, and never invent details about my life.
```

### Test the idea

1. **Harsh judge.** Read the READMEs of Night Desk, Crossed Line and First Ring on GitHub. You are a Twilio engineer who has already heard 50 entries. Score mine and those three from 1 to 10 on technology, design, impact, innovation and presentation. Give the three strongest reasons mine loses, and the cheapest fix for each.
2. **Five real people.** Write 8 neutral questions to ask five people about losing track while someone is talking. Don’t mention my idea until the last question, and don’t ask about diagnoses. Then give me a one-page sheet for noting their exact words.
3. **Rival check.** Search GitHub, Devpost and YouTube for entries to this hackathon about anxiety, attention, listening, memory or music. List each with its link, what it does and how close it is to mine. Run this again on Jan 15.

### Find my own words

4. **Interview me.** Ask me one question at a time, 12 in total, about: a time I missed what someone said, a task I forgot, what a loud day in my head sounds like, my dad’s music at home, and what helps a little. Follow up on anything vague. Afterwards, list my best phrases word for word. Don’t improve them and don’t write new ones.
5. **Slop check.** Here is my script and description: [paste]. Mark every line that any AI or any stranger could have written. For each, ask me a question that would get a real detail to replace it. Don’t rewrite anything.

### Shape the call

6. **Drift without looking broken.** Design the rules for a voice character who loses focus on purpose. How often, at which moments, and what does he say so a first-time caller knows within seconds that it’s intentional? Then cover callers who stay silent, ramble, say “what?”, refuse to play, or ask if he’s an AI. Give turn-by-turn examples for a three-minute call.
7. **Safety.** How should a fictional voice character respond when a caller sounds truly distressed? Use guidance from recognised mental health organisations. Verify the current helplines for India and the US on official sites. Write the plain words he says when he drops the act, and 10 test calls, including ones where the caller is only joking.

### Sound and screen

8. **Audio test.** Using Twilio’s current ConversationRelay docs, write the smallest test that plays a recorded clip, stops it when the caller speaks, then speaks a line. Tell me which file formats work, whether clips and speech stay in order, and how to measure the delay. Then suggest three stock voices for a warm, fast-talking 19-year-old, and a blind listening test to choose one.
9. **Pixel board.** Design one pixel-art screen with 40 lamps and three sound bars, updated live from call events. Cover phones, colour-blind viewers, reduced motion and flash safety, citing the accessibility rule for each. Define the exact events the server sends. Nothing a caller says may appear on it.
10. **Music permission.** My father will make an original tune with no samples. What should a short written permission cover so I can use it in a public MIT-licensed repo, a live phone line, a YouTube video and Twilio’s promotion? Should the music have a different licence from the code? List what a lawyer should check.

### Build it

11. **Rebuild** (run inside the repo in Claude Code). Read every file, then propose a plan before editing. Keep the call loop, signature check, limits and latency metrics. Remove the residents, accusation, rumours and SMS. Build one character with five beats and three song pieces. Code decides the beats; Claude only writes the lines. First write failing tests for: an interruption after a tool call, a reconnect counted as a new call, an unsigned /relay connection, and a long silence that must never end in blame.
12. **Speed and judge access.** Measure time to first word on real calls and show me the three biggest delays. Then compare ways for a judge outside the US to take the call: a browser call, an outbound call, or a phone number. Include cost per minute, abuse limits and what it costs to stay live through Feb 16.

### Win the submission

13. **Video.** Write a shot list under 2 minutes 45 seconds. A live call must be working in the first 10 seconds: noise, then my voice, then quiet. Show the pixel screen beside the phone. Explain who it’s for and how Twilio powers it in under 30 seconds. Use only my own words from prompt 4.
14. **Devpost text and judges’ page.** Using my words, draft the description: what it does, who it’s for, how it uses Twilio, and what changed from Midnight Exchange during the hackathon. Then draft a one-page guide that tells a judge what to say on the call and where to see each of the five criteria.

## Dates

The first live call is the date that matters most. Everything before it is a guess.

- [ ] Today: send the Twilio credit form if you haven’t. By your notes, no codes go out from Dec 23 to Jan 4, and ConversationRelay needs an upgraded account.
- [ ] Dec 25 to 28: prompts 1 to 4. Ask your dad for the tune, as separate drums, bass and melody files.
- [ ] Dec 29 to Jan 4: record your forty murmurs on your phone. Prompts 6 to 11. Play the new version in the terminal.
- [ ] Jan 5 to 10: first live call, then prompts 8 and 12 on real audio. Twilio runs a free ConversationRelay build session with Q&A on Jan 7 at 8:30pm India time.
- [ ] Jan 11 to 17: playtest with five people. Ask each one, “Did you think it was broken?” Rerun prompt 3.
- [ ] Jan 18 to 22: prompts 5, 13 and 14. Record and submit.
- [ ] Jan 23 to 25: spare days only. The deadline is Jan 26, 6:30am in India.
- [ ] Through Feb 16: keep the line live, funded and free to call.

## Sources

Read on Dec 24, 2026. Other sources are linked where they are used.

- Midnight Exchange repo: server and game code read, tests run
- Other switchboard entries: Switchboard 1979, North Pole Hotline, and, from their descriptions only, Switchboard Nine and Switchboard 1947
- Rival features come from each project’s own README and were not tested by phone
