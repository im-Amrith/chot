# Chốt!

> Two market stalls. One impossible tourist. The best English closes the deal.

Chốt! ("deal closed!" in Vietnamese slang) is a two-player voice party game for practising spoken English. Two players run rival stalls at Bến Thành Market and compete, out loud, to sell to the same AI tourist.

Built for the Agora Edtech Sprint (HCM).

**Status:** early development. Playable on one laptop with AI tourists, original art and sound. After each round, players see their best line, better versions with a reason in Vietnamese, and can say one aloud for a $1 bonus. Play between two devices comes next.

## Run it

Needs Node 22.12 or newer.

```
npm install
npm run dev
```

The game opens at http://localhost:5173. The server runs on port 3001. Use desktop Chrome or Edge and allow the microphone. Press T to type instead of talking.

For AI tourists, copy `.env.example` to `.env` and fill in `LLM_BASE_URL`, `LLM_API_KEY` and `LLM_MODEL` for any OpenAI-compatible provider. Without them you play against scripted tourists, and the game shows a "Mock AI" badge. If the AI stops answering during a game, scripted replies take over and the badge says so.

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
