/* Chess Brawlers — the four-player opponent.
   Minimax does not apply with four armies, so this does not pretend to:
   it scores each legal move by what it wins, what it leaves hanging to any
   of the other three, and where it puts the piece. That is enough to stop
   the bot giving material away, which is what makes a weak bot look silly. */
(function (w) {
'use strict';
const C = (typeof require !== 'undefined' && typeof module !== 'undefined')
  ? require('./chess4.js') : w.Chess4;

const LEVELS = {
  1: { name: 'Rookie',  noise: 9,  risk: 0.0, depth: 0 },
  2: { name: 'Fighter', noise: 4,  risk: 0.7, depth: 1 },
  3: { name: 'Veteran', noise: 1.5, risk: 1.0, depth: 1 },
  4: { name: 'Master',  noise: 0,  risk: 1.0, depth: 2 },
};

/** How much material `seat` can lose to any one opponent right now. */
function hanging(pos, seat) {
  let worst = 0;
  for (const o of C.SEATS) {
    if (o === seat || !pos.alive[o]) continue;
    for (const m of C.genPseudo(pos, o)) {
      const q = pos.b[m.to];
      if (q > 0 && C.own(q) === seat) {
        const v = C.VAL[C.typ(q)] || 0;
        if (v > worst) worst = v;
      }
    }
  }
  return worst;
}

/** Distance from the middle of the board, so pieces drift toward the centre. */
function centrality(sq) {
  const [r, c] = C.rc(sq);
  return -(Math.abs(r - 5.5) + Math.abs(c - 5.5));
}

function scoreMove(pos, m, seat, cfg, rnd) {
  const victim = m.ep ? C.P : C.typ(pos.b[m.to]);
  const gain = victim ? (C.VAL[victim] || 0) : 0;
  const moving = C.typ(pos.b[m.from]);

  const nx = C.applyMove(pos, m, seat);
  const risk = cfg.risk ? hanging(nx, seat) * cfg.risk : 0;

  let bonus = 0;
  for (const o of C.SEATS) {
    if (o === seat || !nx.alive[o]) continue;
    if (C.inCheck(nx, o)) {
      bonus += 2;
      if (C.legalMoves(nx, o).length === 0) bonus += C.MATE_BONUS;   // mate is worth taking
    }
  }
  if (m.promo) bonus += 7;

  return gain * 10 - risk * 9 + bonus * 10
       + centrality(m.to) * 0.4
       + (moving === C.P ? 0.3 : 0)
       + (rnd() - 0.5) * cfg.noise * 10;
}

/** Pick a move for `seat`. Returns null when the seat has no legal reply. */
function pickMove(pos, seat, level, seed) {
  const cfg = LEVELS[level] || LEVELS[2];
  let s = (seed || Date.now()) >>> 0;
  const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

  const moves = C.legalMoves(pos, seat);
  if (!moves.length) return null;

  let best = null, bestScore = -Infinity;
  for (const m of moves) {
    const sc = scoreMove(pos, m, seat, cfg, rnd);
    if (sc > bestScore) { bestScore = sc; best = m; }
  }
  return best;
}

const API = { LEVELS, pickMove, hanging };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
w.Chess4Bot = API;
})(typeof window !== 'undefined' ? window : globalThis);
