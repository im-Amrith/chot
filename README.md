# Chốt!

> Two market stalls. One impossible tourist. The best English closes the deal.

Chốt! ("deal closed!" in Vietnamese slang) is a two-player voice party game for practising spoken English. Two players run rival stalls at Bến Thành Market and compete, out loud, to sell to the same AI tourist.

Built for the Agora Edtech Sprint (HCM).

**Status:** early development. Playable on one laptop, or on two with live voice through Agora, with AI tourists, original art and sound. After each round, players see their best line, better versions with a reason in Vietnamese, and can say one aloud for a $1 bonus.

## Run it

Needs Node 22.12 or newer.

```
npm install
npm run dev
```

The game opens at http://localhost:5173. The server runs on port 3001. Use desktop Chrome or Edge and allow the microphone. Press T to type instead of talking.

For AI tourists, copy `.env.example` to `.env` and fill in `LLM_BASE_URL`, `LLM_API_KEY` and `LLM_MODEL` for any OpenAI-compatible provider. Without them you play against scripted tourists, and the game shows a "Mock AI" badge. If the AI stops answering during a game, scripted replies take over and the badge says so.

### Two laptops

Fill in `AGORA_APP_ID` and `AGORA_APP_CERTIFICATE` in `.env` from an Agora project. Choose "Play on two laptops", then send your rival the link or the 4-letter code. Both players should wear headphones. Without the Agora keys the game still works, but the players cannot hear each other through it.

Browsers only allow the microphone on `https://` addresses or `localhost`, so the second laptop needs an HTTPS address. See [Put it online](#put-it-online).

If a player loses the connection, their stall is held for 30 seconds.

### The tourist as a voice in the channel (optional)

With `TOURIST_VOICE=agora`, an Agora Conversational AI agent joins the voice channel of a two-laptop game and says the tourist's lines. It needs only the two Agora values above. Without the setting, and in one-laptop games, the browser speaks.

- Our server still writes every line and decides every sale. The agent only reads lines out through Agora's speak endpoint.
- It cannot hear the players. It has no speech recognition and listens to a user who is never in the channel.
- If it fails or is late, the browser voice says the line.
- There is a pause of about 2 to 5 seconds before it speaks, longer than with the browser voice.
- One agent works for one round, then leaves. It also leaves when the players go or the server shuts down, and Agora ends any session after 5 minutes. On Railway, set `RAILWAY_DEPLOYMENT_DRAINING_SECONDS=10` so that a deploy leaves time to stop it.
- Agora gives 300 free agent minutes a month across your whole account, then charges per minute. The server starts at most 50 sessions of 5 minutes a month in its Agora project, and none if it cannot check the count. Other projects in the same account are not counted.

### Put it online

The `Dockerfile` builds one Node service that serves the game and its WebSocket on the port in `PORT`. The host must provide HTTPS and support WebSockets. It must run exactly one copy, because games live in memory: a restart or a new deploy ends the games being played.

We chose [Railway](https://railway.com)'s free plan. Connect the repo, set the health check path to `/api/health`, and add these variables in the dashboard: `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`, `AGORA_APP_ID`, `AGORA_APP_CERTIFICATE`. The service sleeps when nobody plays, so open the link shortly before a demo.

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

## Layout

- `shared/` - types and pure game rules
- `server/` - Node and Express, owns all game state, and holds the AI and mock tourists
- `client/` - Vite and React

Third-party work is listed in [CREDITS.md](CREDITS.md).
