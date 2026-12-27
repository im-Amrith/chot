# Chốt!

> Two market stalls. One impossible tourist. The best English closes the deal.

Chốt! ("deal closed!" in Vietnamese slang) is a two-player voice party game for practising spoken English. Two players run rival stalls at Bến Thành Market and compete, out loud, to sell to the same AI tourist.

Built for the Agora Edtech Sprint (HCM).

**Status:** early development. Playable on one laptop with a scripted tourist and plain styling. Real AI tourists and play between two devices come next.

## Run it

Needs Node 22.12 or newer.

```
npm install
npm run dev
```

The game opens at http://localhost:5173. The server runs on port 3001. Use desktop Chrome or Edge and allow the microphone. No API key is needed. Press T to type instead of talking.

Optional: copy `.env.example` to `.env` to set the port. The other values are not used yet.

| Command | What it does |
|---|---|
| `npm run dev` | Starts client and server |
| `npm test` | Runs the game rule and server tests |
| `npm run typecheck` | Checks types in every workspace |
| `npm run build`, then `npm start` | Builds, then serves everything from port 3001 |

## Layout

- `shared/` - types and pure game rules
- `server/` - Node and Express, owns all game state, and holds the mock tourist
- `client/` - Vite and React

Third-party work is listed in [CREDITS.md](CREDITS.md).
