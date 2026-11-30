/* Chess Brawlers — four-player chess.
   Board: a 12x12 grid with the four 2x2 corners cut away, so 128 playable
   squares: an 8x8 centre with an 8x2 wing for each army.
   Seats: 1 yellow (bottom), 2 red (left), 3 black (top), 4 blue (right).
   A piece is owner*8 + type; type 1 pawn .. 6 king. Owner 5 means a dead
   army's pieces, which block and can be captured but never move. */
(function (w) {
'use strict';

const N = 12, SQ = N * N, OFF = -1;
const P = 1, KN = 2, B = 3, R = 4, Q = 5, K = 6;
const DEAD = 5;
const SEATS = [1, 2, 3, 4];
const SEAT_NAME = { 1: 'yellow', 2: 'red', 3: 'black', 4: 'blue' };
/* Partners sit opposite each other. */
const TEAM = { 1: 0, 3: 0, 2: 1, 4: 1 };
/* Chess.com scoring: bishops and rooks are both worth 5 here. */
const VAL = [0, 1, 3, 5, 5, 9, 20];
const MATE_BONUS = 20;

const own = p => p > 0 ? (p >> 3) : 0;
const typ = p => p > 0 ? (p & 7) : 0;
const mk  = (o, t) => (o << 3) | t;

const rc = s => [(s / N) | 0, s % N];
const idx = (r, c) => r * N + c;
const onBoard = (r, c) =>
  r >= 0 && r < N && c >= 0 && c < N &&
  !((r < 2 && c < 2) || (r < 2 && c > 9) || (r > 9 && c < 2) || (r > 9 && c > 9));

/* Which way each army's pawns advance, and the squares they capture onto. */
const FWD = { 1: -N, 2: 1, 3: N, 4: -1 };
const DIAG = {
  1: [-N - 1, -N + 1], 2: [1 - N, 1 + N],
  3: [N - 1, N + 1],   4: [-1 - N, -1 + N],
};
/* Home rank (back row) and pawn rank, per seat. */
const HOME = { 1: 11, 2: 0, 3: 0, 4: 11 };
const PAWN_ROW = { 1: 10, 2: 1, 3: 1, 4: 10 };
/* A pawn promotes after eight steps, on the opposite side's pawn rank. */
const PROMO = { 1: 2, 2: 9, 3: 10, 4: 2 };
const BACK = [R, KN, B, Q, K, B, KN, R];

const KNIGHT = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
const KING_D = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
const DIAGS  = [[-1,-1],[-1,1],[1,-1],[1,1]];
const ORTHS  = [[-1,0],[1,0],[0,-1],[0,1]];

/** A fresh board with all four armies set up. */
function makePos() {
  const b = new Int8Array(SQ).fill(OFF);
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++)
      if (onBoard(r, c)) b[idx(r, c)] = 0;

  for (let i = 0; i < 8; i++) {
    const f = 2 + i;                       // the eight files/ranks of the centre
    b[idx(HOME[3], f)]      = mk(3, BACK[i]);          // black, top
    b[idx(PAWN_ROW[3], f)]  = mk(3, P);
    b[idx(HOME[1], f)]      = mk(1, BACK[i]);          // yellow, bottom
    b[idx(PAWN_ROW[1], f)]  = mk(1, P);
    b[idx(f, HOME[2])]      = mk(2, BACK[i]);          // red, left
    b[idx(f, PAWN_ROW[2])]  = mk(2, P);
    b[idx(f, HOME[4])]      = mk(4, BACK[i]);          // blue, right
    b[idx(f, PAWN_ROW[4])]  = mk(4, P);
  }

  return {
    b,
    turn: 1,                                   // yellow moves first
    alive: { 1: true, 2: true, 3: true, 4: true },
    points: { 1: 0, 2: 0, 3: 0, 4: 0 },
    ep: { 1: -1, 2: -1, 3: -1, 4: -1 },        // en-passant square per seat
    castle: { 1: 3, 2: 3, 3: 3, 4: 3 },        // bit 1 kingside, bit 2 queenside
    half: 0, ply: 0,
    mode: 'ffa',                                // or 'teams'
  };
}

const kingSq = (b, seat) => {
  const want = mk(seat, K);
  for (let s = 0; s < SQ; s++) if (b[s] === want) return s;
  return -1;
};

/** Is `sq` attacked by `by`? Dead armies attack nothing. */
function attacked(b, sq, by) {
  const [r, c] = rc(sq);
  /* pawns: a pawn on sq - diag attacks sq */
  for (const d of DIAG[by]) {
    const from = sq - d;
    if (from < 0 || from >= SQ) continue;
    const fr = (from / N) | 0, fc = from % N;
    if (Math.abs(fr - r) > 1 || Math.abs(fc - c) > 1) continue;
    if (b[from] === mk(by, P)) return true;
  }
  for (const d of KNIGHT) {
    const y = r + d[0], x = c + d[1];
    if (onBoard(y, x) && b[idx(y, x)] === mk(by, KN)) return true;
  }
  for (const d of KING_D) {
    const y = r + d[0], x = c + d[1];
    if (onBoard(y, x) && b[idx(y, x)] === mk(by, K)) return true;
  }
  for (const d of DIAGS) {
    let y = r + d[0], x = c + d[1];
    while (onBoard(y, x)) {
      const q = b[idx(y, x)];
      if (q !== 0) { if (q === mk(by, B) || q === mk(by, Q)) return true; break; }
      y += d[0]; x += d[1];
    }
  }
  for (const d of ORTHS) {
    let y = r + d[0], x = c + d[1];
    while (onBoard(y, x)) {
      const q = b[idx(y, x)];
      if (q !== 0) { if (q === mk(by, R) || q === mk(by, Q)) return true; break; }
      y += d[0]; x += d[1];
    }
  }
  return false;
}

/** Is this seat's king attacked by anyone still playing? */
function inCheck(pos, seat) {
  const ks = kingSq(pos.b, seat);
  if (ks < 0) return false;
  for (const o of SEATS)
    if (o !== seat && pos.alive[o] && attacked(pos.b, ks, o)) return true;
  return false;
}

function genPseudo(pos, seat) {
  const b = pos.b, out = [];
  const add = (from, to, extra) =>
    out.push(Object.assign({ from, to, promo: 0, ep: false, castle: 0, dbl: false,
                             cap: b[to] > 0 }, extra));
  for (let s = 0; s < SQ; s++) {
    const pc = b[s];
    if (pc <= 0 || own(pc) !== seat) continue;
    const t = typ(pc), [r, c] = rc(s);

    if (t === P) {
      const f = FWD[seat], one = s + f;
      const [orr, oc] = rc(one);
      if (one >= 0 && one < SQ && onBoard(orr, oc) && b[one] === 0) {
        const atPromo = (seat === 1 || seat === 3) ? orr === PROMO[seat] : oc === PROMO[seat];
        if (atPromo) for (const pr of [Q, R, B, KN]) add(s, one, { promo: pr });
        else {
          add(s, one, {});
          const home = (seat === 1 || seat === 3) ? r === PAWN_ROW[seat] : c === PAWN_ROW[seat];
          const two = one + f, [tr, tc2] = rc(two);
          if (home && two >= 0 && two < SQ && onBoard(tr, tc2) && b[two] === 0)
            add(s, two, { dbl: true });
        }
      }
      for (const d of DIAG[seat]) {
        const to = s + d;
        if (to < 0 || to >= SQ) continue;
        const [tr, tc2] = rc(to);
        if (Math.abs(tr - r) > 1 || Math.abs(tc2 - c) > 1) continue;
        if (!onBoard(tr, tc2)) continue;
        const q = b[to];
        if (q > 0 && own(q) !== seat) {
          const atPromo = (seat === 1 || seat === 3) ? tr === PROMO[seat] : tc2 === PROMO[seat];
          if (atPromo) for (const pr of [Q, R, B, KN]) add(s, to, { promo: pr });
          else add(s, to, {});
        } else if (q === 0) {
          for (const o of SEATS)
            if (o !== seat && pos.ep[o] === to) { add(s, to, { ep: true, cap: true, epOwner: o }); break; }
        }
      }
      continue;
    }

    if (t === KN || t === K) {
      for (const d of (t === KN ? KNIGHT : KING_D)) {
        const y = r + d[0], x = c + d[1];
        if (!onBoard(y, x)) continue;
        const to = idx(y, x), q = b[to];
        if (q > 0 && own(q) === seat) continue;
        add(s, to, {});
      }
      continue;
    }

    for (const d of (t === B ? DIAGS : t === R ? ORTHS : DIAGS.concat(ORTHS))) {
      let y = r + d[0], x = c + d[1];
      while (onBoard(y, x)) {
        const to = idx(y, x), q = b[to];
        if (q > 0) { if (own(q) !== seat) add(s, to, {}); break; }
        add(s, to, {});
        y += d[0]; x += d[1];
      }
    }
  }
  return out;
}

function clone(pos) {
  return {
    b: Int8Array.from(pos.b),
    turn: pos.turn,
    alive: Object.assign({}, pos.alive),
    points: Object.assign({}, pos.points),
    ep: Object.assign({}, pos.ep),
    castle: Object.assign({}, pos.castle),
    half: pos.half, ply: pos.ply, mode: pos.mode,
  };
}

/** Apply a move for `seat`, returning a fresh position. Does not rotate the turn. */
function applyMove(pos, m, seat) {
  const nx = clone(pos), b = nx.b;
  const piece = b[m.from], t = typ(piece);
  let gained = 0;

  if (m.ep) {
    const victimSq = m.to - FWD[m.epOwner];
    gained += VAL[typ(b[victimSq])] || 0;
    b[victimSq] = 0;
  } else if (b[m.to] > 0) {
    gained += VAL[typ(b[m.to])] || 0;
  }

  b[m.to] = m.promo ? mk(seat, m.promo) : piece;
  b[m.from] = 0;
  nx.points[seat] += gained;

  for (const o of SEATS) nx.ep[o] = -1;
  if (m.dbl) nx.ep[seat] = m.from + FWD[seat];

  nx.half = (t === P || gained) ? 0 : nx.half + 1;
  nx.ply++;
  return nx;
}

function legalMoves(pos, seat) {
  seat = seat || pos.turn;
  if (!pos.alive[seat]) return [];
  const out = [];
  for (const m of genPseudo(pos, seat)) {
    const nx = applyMove(pos, m, seat);
    if (!inCheck(nx, seat)) out.push(m);
  }
  return out;
}

/** Turn a mated or resigned army into dead obstacles. */
function killSeat(pos, seat) {
  pos.alive[seat] = false;
  for (let s = 0; s < SQ; s++) {
    const p = pos.b[s];
    if (p > 0 && own(p) === seat) pos.b[s] = mk(DEAD, typ(p));
  }
}

const livingSeats = pos => SEATS.filter(s => pos.alive[s]);

/** A seat that resigns or runs out of time leaves its pieces behind as obstacles. */
function forfeit(pos, seat) {
  if (!pos.alive[seat]) return;
  killSeat(pos, seat);
  if (pos.turn === seat) nextTurn(pos, null);
}

/** Advance to the next living seat, eliminating anyone with no legal reply. */
function nextTurn(pos, lastMover) {
  const order = [1, 2, 3, 4];
  let i = order.indexOf(pos.turn);
  for (let n = 0; n < 4; n++) {
    i = (i + 1) % 4;
    const seat = order[i];
    if (!pos.alive[seat]) continue;
    pos.turn = seat;
    if (legalMoves(pos, seat).length === 0) {
      const mated = inCheck(pos, seat);
      killSeat(pos, seat);
      if (mated && lastMover && pos.alive[lastMover]) pos.points[lastMover] += MATE_BONUS;
      continue;
    }
    return { eliminated: null };
  }
  return { eliminated: 'all' };
}

function gameOver(pos) {
  const live = livingSeats(pos);
  /* Fifty moves with no pawn move and no capture ends it on points. */
  if (pos.half >= 100) {
    let best = null;
    for (const s of SEATS) if (best === null || pos.points[s] > pos.points[best]) best = s;
    return { over: true, winner: pos.mode === 'teams' ? TEAM[best] : best,
             kind: 'fifty', reason: 'fifty-move rule' };
  }
  if (pos.mode === 'teams') {
    const teams = new Set(live.map(s => TEAM[s]));
    if (teams.size <= 1) return { over: true, winner: live.length ? TEAM[live[0]] : null, kind: 'team' };
    return { over: false };
  }
  if (live.length <= 1) {
    let best = null;
    for (const s of SEATS) if (best === null || pos.points[s] > pos.points[best]) best = s;
    return { over: true, winner: best, kind: 'points' };
  }
  return { over: false };
}

const sqName = s => {
  const [r, c] = rc(s);
  return String.fromCharCode(97 + c) + (N - r);
};
const moveStr = m => sqName(m.from) + sqName(m.to) + (m.promo ? 'nbrq'[[KN,B,R,Q].indexOf(m.promo)] : '');

function findMove(pos, str, seat) {
  for (const m of legalMoves(pos, seat)) if (moveStr(m) === str) return m;
  return null;
}

function perft(pos, d) {
  if (d === 0) return 1;
  let n = 0;
  for (const m of legalMoves(pos, pos.turn)) {
    const nx = applyMove(pos, m, pos.turn);
    nextTurn(nx, pos.turn);
    n += perft(nx, d - 1);
  }
  return n;
}

const API = { N, SQ, P, KN, B, R, Q, K, DEAD, SEATS, SEAT_NAME, TEAM, VAL, MATE_BONUS,
  own, typ, mk, rc, idx, onBoard, FWD, HOME, PAWN_ROW, PROMO, BACK,
  makePos, kingSq, attacked, inCheck, genPseudo, applyMove, legalMoves,
  killSeat, forfeit, livingSeats, nextTurn, gameOver, sqName, moveStr, findMove, perft, clone };

if (typeof module !== 'undefined' && module.exports) module.exports = API;
w.Chess4 = API;
})(typeof window !== 'undefined' ? window : globalThis);
