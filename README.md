# Chốt!

> Two market stalls. One impossible tourist. The best English closes the deal.

Chốt! ("deal closed!" in Vietnamese slang) is a two-player voice party game for practising spoken English. Two players run rival stalls at Bến Thành Market and compete, out loud, to sell to the same AI tourist.

**Play it now: https://chot-production.up.railway.app** (desktop Chrome or Edge, with a microphone)

Built for the Agora Edtech Sprint (HCM).

![A duel in progress: both stalls sell a hat to Max the backpacker, who uses one price against the other](submission/images/reply2.png)

After each round, both players see their best line, better versions with a reason in Vietnamese, and can say one aloud for a $1 bonus. It scores the words, never the accent.

![The feedback after a round, with scores for clear, polite and persuasive](submission/images/review.png)

## How to play

Both stalls sell the same item. Take turns to sell it out loud, up to 3 pitches each. Give a price and a good reason.

| Action | Stall A | Stall B |
|---|---|---|
| Hold to talk, 12 seconds at most | Q | P |
| **Chốt!** Close the deal at your latest price | W | O |
| **Chen ngang!** Cut in with an extra 8-second pitch, once a round | E | I |

- Good pitches push up your interest meter. **Chốt!** works from 70, if your price is within the tourist's hidden budget. Too early costs you 15 points.
- If nobody closes, the tourist buys from the favourite, or walks away.
- Profit is the price minus what the item cost you. The highest profit wins.
- Play one tourist, or all three in a row. On two laptops, each player can use either set of keys.

The tourists are Max, who hates spending, Walter, who misses his cat, and Bella, who wants it free.

## Run it

Needs Node 22.12 or newer.

```
npm install
npm run dev
```

The game opens at http://localhost:5173. The server runs on port 3001. Use desktop Chrome or Edge and allow the microphone. Press T to type instead of talking.

### Without any keys

You need no accounts and no `.env` file. The tourists then use scripted lines and simple scoring, and the game shows a "Mock AI" badge. Everything else works on one laptop: the rules, voices, feedback and bonus. If your microphone or browser can't be used, choose "Type instead" on the title screen.

### With AI tourists

Copy `.env.example` to `.env` and fill in `LLM_BASE_URL`, `LLM_API_KEY` and `LLM_MODEL` for any OpenAI-compatible provider. If the AI stops answering during a game, scripted replies take over and the badge says so.

### Two laptops

Fill in `AGORA_APP_ID` and `AGORA_APP_CERTIFICATE` in `.env` from an Agora project. Choose "Play on two laptops", then send your rival the link or the 4-letter code. Both players should wear headphones. Without the Agora keys the game still works, but the players cannot hear each other through it.

Browsers only allow the microphone on `https://` addresses or `localhost`, so the second laptop needs an HTTPS address. See [Put it online](#put-it-online).

If a player loses the connection, their stall is held for 30 seconds.

### Put it online

The `Dockerfile` builds one Node service that serves the game and its WebSocket on the port in `PORT`. The host must provide HTTPS and support WebSockets. It must run exactly one copy, because games live in memory: a restart or a new deploy ends the games being played.

We picked [Railway](https://railway.com)'s free plan. Connect the repo, set the health check path to `/api/health`, and add these variables in the dashboard: `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`, `AGORA_APP_ID`, `AGORA_APP_CERTIFICATE`. The service sleeps when nobody plays, so open the link shortly before a demo.

`/api/health` answers `{"ok":true,"ai":true,"voice":true}`. `ai` or `voice` is `false` when its keys are missing.

Limits that protect a public link:

| Limit | Default |
|---|---|
| AI requests a day, everybody together | 90, or `AI_DAILY_LIMIT` |
| AI pitches a day in games one visitor opened | 48, or `AI_VISITOR_DAILY_LIMIT` |
| New games per visitor | 40 an hour |
| Wrong room codes per visitor | 30 in 5 minutes |
| Connections per visitor | 60 at once |
| Games at once | 300 |

When an AI limit is reached, scripted tourist replies take over and the badge says so. A visitor is an IP address, so people on one network share these. Your own computer has no visitor limits, only the daily one. The counts are in memory and start again when the server restarts, so also set a spending limit with your AI provider if you pay for it.

| Command | What it does |
|---|---|
| `npm run dev` | Starts client and server |
| `npm test` | Runs the game rule and server tests |
| `npm run tune` | Sends 36 sample pitches to the real AI and prints the scores. `npm run tune grandpa` sends 12 |
| `npm run typecheck` | Checks types in every workspace |
| `npm run build`, then `npm start` | Builds, then serves everything from port 3001 |

## Architecture

```mermaid
flowchart LR
  A["Browser, stall A<br>speech to text, tourist voice"] <-->|"moves and game state"| S["Node server<br>rules, scores, sales"]
  B["Browser, stall B<br>speech to text, tourist voice"] <-->|"moves and game state"| S
  A <-.->|"live voice"| AG(("Agora RTC"))
  B <-.->|"live voice"| AG
  S -->|"one request per pitch"| AI["AI model<br>reply, ratings, better sentence"]
```

- The server owns the game. Browsers send moves over a WebSocket and draw what comes back.
- The AI plays the tourist and rates each pitch from 0 to 10. The server turns the ratings into interest and decides every sale. The model never sees the hidden budget.
- If the AI fails twice or needs more than 8 seconds, a scripted reply takes over and the round goes on.
- Players' voices travel through Agora, not through our server. The server only signs short-lived tokens.
- Rooms live in memory. There is no database and no login.


- `shared/` - types and pure game rules
- `server/` - Node and Express, owns all game state, and holds the AI and mock tourists
- `client/` - Vite and React
- `submission/` - pitch deck, video script and Devpost text

Third-party work is listed in [CREDITS.md](CREDITS.md).
