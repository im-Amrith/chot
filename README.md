# Chốt!

> Two market stalls. One impossible tourist. The best English closes the deal.

Chốt! ("deal closed!" in Vietnamese slang) is a two-player voice party game for practising spoken English. Two players run rival stalls at Bến Thành Market and compete, out loud, to sell to the same AI tourist.

Built for the Agora Edtech Sprint (HCM).

**Status:** early development. The game rules are written and tested. The page is still a placeholder.

## Run it

Needs Node 22.12 or newer.

```
npm install
npm run dev
```

The game opens at http://localhost:5173. The server runs on port 3001.

Optional: copy `.env.example` to `.env` to set the port. The other values are not used yet.

| Command | What it does |
|---|---|
| `npm run dev` | Starts client and server |
| `npm test` | Runs the game rule tests |
| `npm run typecheck` | Checks types in every workspace |
| `npm run build`, then `npm start` | Builds, then serves everything from port 3001 |

## Layout

- `shared/` - types and pure game rules
- `server/` - Node and Express, owns all game state
- `client/` - Vite and React

Third-party work is listed in [CREDITS.md](CREDITS.md).
