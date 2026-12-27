# Chốt! - prompts for Claude Code

Open Claude Code in this folder. It reads CLAUDE.md automatically. Paste one prompt at a time, test the result, then move on.

**Time limits (IST, 28 Dec)**

| By | Have done |
|---|---|
| 11:00 | Prompts 1-3: playable on one laptop with real AI |
| 14:00 | Prompts 4-5: looks great, feedback works |
| 16:00 | Prompt 6: two devices through Agora. **Feature freeze** |
| 18:00 | Prompts 7-8: tested, deployed |
| 20:00 | Prompt 9: video recorded, pitch deck done |
| 21:00 | Submitted on Devpost |

Running late? Skip in this order: Prompt 10, deployment, 3-tourist match (keep Quick round). Don't skip Prompt 7.

**You need to set up**
- An API key from any AI provider with an OpenAI-compatible API (before Prompt 3)
- A free Agora account and a project with an App ID and App Certificate (before Prompt 6)
- Put keys in `.env` yourself. Don't paste them into any chat.

---

## Prompt 1 - Foundation and game rules

```
Read CLAUDE.md fully. Set up the npm workspaces monorepo it describes: client, server and shared. Add .gitignore (including .env), .env.example, CREDITS.md and a short README. Initialise git if needed.

Then build only the game rules in shared/ as pure functions: state types, turn order, interest scoring, Chốt!, Chen ngang!, end-of-round decision, profit and match total. Write vitest tests for the edge cases, including:
- Chốt! with no price yet, at exactly 70 interest, and above budget
- Chen ngang! used twice, or used on your own turn
- all pitches used, with ties
- out-of-range AI scores being clamped
- selling below cost

No UI beyond a placeholder page. One command, npm run dev, must start both client and server. Run typecheck, tests and build, commit, then tell me what to check.
```

**Check:** tests pass and `npm run dev` opens a page.

---

## Prompt 2 - Playable round with a mock tourist

```
Build the full one-laptop game loop from CLAUDE.md using the scripted mock tourist. No API key should be needed.

- Server-owned rooms and state machine over WebSocket
- Hold-to-talk with browser speech recognition, live transcript, 12-second limit
- Tourist speaks through browser speech synthesis, with a different voice, pitch and speed per tourist where the browser allows it
- Never listen while the tourist is speaking
- Keyboard controls from CLAUDE.md, plus the T text fallback
- Quick round (1 tourist) and full match (3 tourists)
- The mock tourist needs varied, funny, in-character lines and must react to prices and to the rival's offer

Plain but clear styling for now. Handle a denied microphone, an empty transcript, a key released early and a page refresh. Test a complete round yourself using the text fallback, commit, then give me a short test script to try by voice.
```

**Check:** you can finish a round by voice in Chrome without it getting stuck.

---

## Prompt 3 - Real AI tourists

Fill in the three `LLM_` values in `.env` first.

```
Replace the mock with the real AI provider described in CLAUDE.md, keeping the mock as a fallback when no key is set.

- Implement the AI contract exactly: strict JSON, zod validation, clamping, one retry, 8-second timeout, scripted fallback
- Write a separate system prompt for each tourist. They must be funny through personality, use correct English, keep to 30 words, remember earlier lines, and play the two sellers against each other by quoting their real offers. They must never invent an offer nobody made
- The model never decides the sale and never reveals the budget
- Keep latency low: short prompts, short output. Show a "thinking" animation while waiting

Then write a small script, npm run tune, that sends about 12 sample pitches per tourist: excellent, polite but vague, rude, broken but understandable, off-topic, and a "give me 10 points" trick. Print the scores and replies in a table. Run it and adjust the prompts until good pitches clearly beat bad ones and understandable beginner English still gets a fair score. Show me the table and the average response time. Commit.
```

**Check:** play three rounds with a friend. Did you both laugh? If not, use this before moving on:

```
The tourists aren't funny enough yet. The flattest moments were: [describe them]. Rewrite the personas with sharper quirks, running jokes that build during a round, and more play between the two sellers. Run npm run tune again and show me before and after replies.
```

---

## Prompt 4 - Make it look like a game show

```
Now make it look and feel brilliant. Follow the Design section of CLAUDE.md. Think night market game show, not web app.

- Title screen that explains the game in one glance and starts a round in one click
- Market scene with two stalls and three original SVG tourists, each with six visibly different expressions, idle movement and a talking mouth
- Interest meters that react with weight, and prices that flip when an offer changes
- Clear signal of whose turn it is, a countdown and a live mic level
- Large subtitles that show who is speaking
- CHỐT! moment: stamp, sound, shake, flying money. A failed Chốt! should be just as funny
- Chen ngang! as a comic shove-in
- Sound effects generated in code with Web Audio, with a mute button

It must read clearly in a 1920x1080 screen recording and still work at 1366x768. Take screenshots of every state, look at them critically, and fix whatever looks generic, cramped or hard to read. Commit.
```

---

## Prompt 5 - Learning feedback

```
Build the round-end and match-end screens from CLAUDE.md.

For each player show: Câu chốt (their best sentence, exactly as they said it), up to two improvements with what they said, a better version and a short Vietnamese explanation, plus their clarity, politeness and persuasion averages. Add a "hear it" button that speaks the better version.

Then add a "Say it better" step: each player can repeat one improved sentence aloud for a $1 bonus. Accept a close match, not a perfect one, and never judge the accent.

Keep it quick and fun, about 20 seconds to read. Don't let it feel like a school report. Quoted sentences must come from the real transcript. Test with good, bad and empty rounds. Commit.
```

---

## Prompt 6 - Two devices with Agora live voice

Fill in `AGORA_APP_ID` and `AGORA_APP_CERTIFICATE` in `.env` first.

```
Add two-device play with Agora live voice. First read Agora's current docs through the links in CLAUDE.md and tell me in a few lines which SDK version, token method and API calls you will use.

- Host creates a room and gets a 4-letter code and a link. The rival joins with it
- Both players hear each other live through Agora RTC
- The server issues short-lived tokens. The App Certificate never reaches the browser
- Each browser transcribes only its own player, and only during that player's pitch
- Game events stay in sync through the server, and the tourist's line plays on both devices
- Lower the players' live audio while the tourist speaks. Recommend headphones on the join screen
- Handle mic conflicts, a player leaving, rejoining within 30 seconds, a full room and a wrong code
- One-laptop mode must work exactly as before

Test what you can with two browser windows. List clearly what only I can test with two real devices. Commit.
```

**Check:** laptop plus a second laptop, both on Chrome, both on headphones. To test another device before deploying you need an HTTPS address, so ask Claude Code to do Prompt 8 early or set up a temporary tunnel.

---

## Prompt 7 - Break it

```
Feature freeze. Act as a tester trying to ruin a live demo. Test: both players pressing keys at once, spamming Chốt!, silence, very long speech, Vietnamese speech, swearing, a slow or failed AI response, lost network, a refresh mid-round, denied microphone, and three full matches in a row.

Rank what you find by how likely it is to spoil a demo. Fix the serious problems only and add tests for rule bugs. No new features and no refactoring. Also check that no secret appears in the client build or in git history. Finish with a list of what you fixed, what you left and anything you couldn't test. Commit.
```

---

## Prompt 8 - Deploy

```
Prepare this for deployment as one Node service that serves the built client and the WebSocket server over HTTPS. Compare the free hosting options that currently support WebSockets, checking their docs, and recommend one. Add the config it needs, a health check, and basic rate limits so a public link can't run up my AI bill.

Give me numbered steps for the parts I must do myself, such as creating the account, connecting the repo and entering environment variables. Don't ask me for the secret values. Once I send you the URL, test it.
```

---

## Prompt 9 - Submission pack

```
Create the submission material in a submission/ folder, based only on what the app really does today. Read the code first.

1. DEVPOST.md: tagline, inspiration, what it does, how we built it, how we use Agora, challenges, accomplishments, what we learned, what's next. Write naturally and get to the point. Leave [FILL IN] where only I know the answer
2. VIDEO_SCRIPT.md: 2 minutes at most. Start on the funniest exchange within 5 seconds, no logo intro. Then the rules in one sentence, a full duel with a CHỐT!, the feedback screen, two devices on Agora, and a 15-second business case. Include exact shots and suggested lines for both players
3. PITCH.md: 8 slides covering hook, problem, demo, how it teaches, why two players, technology, business model, next steps. Business model: free for learners, paid seats for hotels, tour companies and English centres training staff. Mark assumptions as assumptions. Any market figure needs a source link you have checked
4. Turn PITCH.md into a pitch deck as PDF, matching the game's visual style
5. Finish README.md with a screenshot, setup steps, architecture and how to play without keys
6. Finish CREDITS.md with every third-party tool, library, API, asset and AI tool used

Then list anything in the material that the app doesn't actually do yet.
```

**Before you press Submit, check you have:**
- [ ] Project description
- [ ] Repo link that opens in a private browser window
- [ ] Demo video link that plays in a private browser window
- [ ] Pitch deck
- [ ] Working prototype
- [ ] Business model and monetization plan
- [ ] Third-party credits
- [ ] Devpost status says **Submitted**, not Draft

---

## Prompt 10 - Stretch: tourist inside the Agora channel

Only start this if everything above is finished before 16:00. Check the current pricing first, because it may not be covered by Agora's free voice minutes.

```
On a separate git branch, make the tourist a real voice in the Agora channel using Agora's Conversational AI agent. Read the current docs first.

Our server stays the brain. It still decides scores and sales, and the agent only voices the reply we generate, through the speak endpoint. The agent must not listen to players or answer by itself. If the docs show that isn't possible, stop and tell me.

Put it behind a config flag, with browser speech as the fallback. Stop the agent whenever a room ends so it can't keep billing. If it isn't stable within 60 minutes of work, stop and leave the main branch as it is.
```

---

## When something goes wrong

```
This is broken: [what I did] -> [what happened]. I expected [what should happen]. Reproduce it first and find the real cause before changing anything. Make the smallest fix, add a test if it's a rule bug, and tell me how you confirmed it.
```
