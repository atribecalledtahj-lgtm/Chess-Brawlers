# Chess Brawlers

A chess platform where every capture cuts to a fight.

## Playing

- **Online** — rated matches at 3, 5, 10 and 60 minutes, with live clocks,
  matchmaking, ratings and a leaderboard. No multi-day games.
- **Karate Mode** — 2D anime fights against the computer, five levels, four play styles.
- **3D Battle Mode** — a rotatable 3D board with weapons and magic.

Add it to an iPhone home screen from Safari: **Share → Add to Home Screen**.

## How it is put together

| File | What it does |
| --- | --- |
| `index.html` | Lobby: sign in, pick a time control, find an opponent |
| `game.html` | The online match: board, clocks, fights, resign and draw |
| `karate.html`, `3d.html` | Play the computer, offline |
| `leaderboard.html`, `profile.html` | Ranks, ratings and game history |
| `engine.js` | Chess rules and the computer opponent's search |
| `cb.js`, `cb.css` | Shared client core and styling |
| `sw.js` | Offline caching |

The back end is Supabase: Postgres for players and games, realtime for live
moves, and an edge function (`server/play/`) that is the only thing allowed to
write to a game.

## Fair play

The browser is never trusted. Every move is replayed and re-validated on the
server against a rule set verified with standard perft positions, and both
clocks are measured from the server's own timestamps. Online games show no
evaluation bar and have no hint button.
