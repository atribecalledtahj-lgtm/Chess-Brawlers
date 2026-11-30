/* Chess Brawlers — compact rule set for the game server.
   Board: 64 squares, index 0 = a8 .. 63 = h1.
   Pieces: 1 pawn, 2 knight, 3 bishop, 4 rook, 5 queen, 6 king; positive = white.
   Positions are immutable: apply() returns a new position. */
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
const FILES = 'abcdefgh', LET = ' PNBRQK';

const KN = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
const KG = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
const DIAG = [[-1,-1],[-1,1],[1,-1],[1,1]], ORTH = [[-1,0],[1,0],[0,-1],[0,1]];
const ALL = DIAG.concat(ORTH);
const KNT = [], KGT = [];
for (let s = 0; s < 64; s++) {
  const r = s >> 3, c = s & 7; KNT[s] = []; KGT[s] = [];
  for (const d of KN) { const y = r + d[0], x = c + d[1]; if (y >= 0 && y < 8 && x >= 0 && x < 8) KNT[s].push(y * 8 + x); }
  for (const d of KG) { const y = r + d[0], x = c + d[1]; if (y >= 0 && y < 8 && x >= 0 && x < 8) KGT[s].push(y * 8 + x); }
}

function makePos(fen) {
  const p = (fen || START).split(' ');
  const b = new Int8Array(64);
  let i = 0;
  for (const ch of p[0]) {
    if (ch === '/') continue;
    if (ch >= '1' && ch <= '8') { i += +ch; continue; }
    const lo = ch.toLowerCase();
    b[i++] = (ch === lo ? -1 : 1) * ('pnbrqk'.indexOf(lo) + 1);
  }
  const cs = p[2] || '-';
  return {
    b, turn: p[1] === 'b' ? -1 : 1,
    castle: (cs.includes('K') ? 1 : 0) | (cs.includes('Q') ? 2 : 0) | (cs.includes('k') ? 4 : 0) | (cs.includes('q') ? 8 : 0),
    ep: (p[3] && p[3] !== '-') ? (8 - +p[3][1]) * 8 + (p[3].charCodeAt(0) - 97) : -1,
    half: +(p[4] || 0), full: +(p[5] || 1),
  };
}

const kingSq = (b, color) => { for (let i = 0; i < 64; i++) if (b[i] === color * K) return i; return -1; };

/** Is `sq` attacked by side `by` on board `b`? */
function attacked(b, sq, by) {
  const r = sq >> 3, c = sq & 7;
  const pr = by === 1 ? r + 1 : r - 1;        // a white pawn on r+1 attacks upward into sq
  if (pr >= 0 && pr < 8) {
    if (c > 0 && b[pr * 8 + c - 1] === by * P) return true;
    if (c < 7 && b[pr * 8 + c + 1] === by * P) return true;
  }
  for (const s of KNT[sq]) if (b[s] === by * N) return true;
  for (const s of KGT[sq]) if (b[s] === by * K) return true;
  for (const d of DIAG) {
    let y = r + d[0], x = c + d[1];
    while (y >= 0 && y < 8 && x >= 0 && x < 8) {
      const q = b[y * 8 + x];
      if (q) { if (q === by * B || q === by * Q) return true; break; }
      y += d[0]; x += d[1];
    }
  }
  for (const d of ORTH) {
    let y = r + d[0], x = c + d[1];
    while (y >= 0 && y < 8 && x >= 0 && x < 8) {
      const q = b[y * 8 + x];
      if (q) { if (q === by * R || q === by * Q) return true; break; }
      y += d[0]; x += d[1];
    }
  }
  return false;
}

/** Pseudo-legal moves: {from,to,promo,ep,castle,dbl,cap}. King safety filtered in legalMoves. */
function genPseudo(pos) {
  const b = pos.b, us = pos.turn, out = [];
  const add = (from, to, extra) => out.push(Object.assign({ from, to, promo: 0, ep: false, castle: false, dbl: false, cap: b[to] !== 0 }, extra));
  for (let sq = 0; sq < 64; sq++) {
    const pc = b[sq];
    if (!pc || Math.sign(pc) !== us) continue;
    const t = Math.abs(pc), r = sq >> 3, c = sq & 7;
    if (t === P) {
      const dir = us === 1 ? -8 : 8;
      const last = us === 1 ? 0 : 7, start = us === 1 ? 6 : 1;
      const one = sq + dir;
      if (one >= 0 && one < 64 && b[one] === 0) {
        if ((one >> 3) === last) for (const pr of [Q, R, B, N]) add(sq, one, { promo: pr });
        else {
          add(sq, one, {});
          const two = one + dir;
          if (r === start && b[two] === 0) add(sq, two, { dbl: true });
        }
      }
      for (const dc of [-1, 1]) {
        const x = c + dc;
        if (x < 0 || x > 7) continue;
        const to = one + dc;
        if (to < 0 || to > 63) continue;
        if (b[to] && Math.sign(b[to]) !== us) {
          if ((to >> 3) === last) for (const pr of [Q, R, B, N]) add(sq, to, { promo: pr });
          else add(sq, to, {});
        } else if (b[to] === 0 && to === pos.ep) {
          add(sq, to, { ep: true, cap: true });
        }
      }
    } else if (t === N || t === K) {
      for (const to of (t === N ? KNT[sq] : KGT[sq])) {
        if (b[to] && Math.sign(b[to]) === us) continue;
        add(sq, to, {});
      }
      if (t === K) {
        const home = us === 1 ? 60 : 4;
        const kBit = us === 1 ? 1 : 4, qBit = us === 1 ? 2 : 8;
        const rookK = us === 1 ? 63 : 7, rookQ = us === 1 ? 56 : 0;
        if (sq === home && !attacked(b, home, -us)) {
          if ((pos.castle & kBit) && b[home + 1] === 0 && b[home + 2] === 0 && b[rookK] === us * R
            && !attacked(b, home + 1, -us) && !attacked(b, home + 2, -us)) add(sq, home + 2, { castle: true, cap: false });
          if ((pos.castle & qBit) && b[home - 1] === 0 && b[home - 2] === 0 && b[home - 3] === 0 && b[rookQ] === us * R
            && !attacked(b, home - 1, -us) && !attacked(b, home - 2, -us)) add(sq, home - 2, { castle: true, cap: false });
        }
      }
    } else {
      for (const d of (t === B ? DIAG : t === R ? ORTH : ALL)) {
        let y = r + d[0], x = c + d[1];
        while (y >= 0 && y < 8 && x >= 0 && x < 8) {
          const to = y * 8 + x, q = b[to];
          if (q) { if (Math.sign(q) !== us) add(sq, to, {}); break; }
          add(sq, to, {});
          y += d[0]; x += d[1];
        }
      }
    }
  }
  return out;
}

/** Castling rights lost when a square is vacated or captured on. */
function castleMask(sq) {
  if (sq === 60) return 3;       // white king home
  if (sq === 63) return 1;       // h1
  if (sq === 56) return 2;       // a1
  if (sq === 4)  return 12;      // black king home
  if (sq === 7)  return 4;       // h8
  if (sq === 0)  return 8;       // a8
  return 0;
}

/** Apply a move, returning a fresh position. */
function apply(pos, m) {
  const b = Int8Array.from(pos.b);
  const us = pos.turn, piece = b[m.from], t = Math.abs(piece);
  let captured = b[m.to] !== 0;

  b[m.to] = m.promo ? us * m.promo : piece;
  b[m.from] = 0;

  if (m.ep) { b[m.to + (us === 1 ? 8 : -8)] = 0; captured = true; }
  if (m.castle) {
    if (m.to === 62) { b[61] = b[63]; b[63] = 0; }
    else if (m.to === 58) { b[59] = b[56]; b[56] = 0; }
    else if (m.to === 6) { b[5] = b[7]; b[7] = 0; }
    else if (m.to === 2) { b[3] = b[0]; b[0] = 0; }
  }

  const castle = pos.castle & ~castleMask(m.from) & ~castleMask(m.to);
  return {
    b, turn: -us, castle,
    ep: m.dbl ? (m.from + m.to) >> 1 : -1,
    half: (t === P || captured) ? 0 : pos.half + 1,
    full: us === -1 ? pos.full + 1 : pos.full,
  };
}

function legalMoves(pos) {
  const us = pos.turn, out = [];
  for (const m of genPseudo(pos)) {
    const nx = apply(pos, m);
    if (!attacked(nx.b, kingSq(nx.b, us), -us)) out.push(m);
  }
  return out;
}

const inCheck = pos => attacked(pos.b, kingSq(pos.b, pos.turn), -pos.turn);
const sqName = sq => FILES[sq & 7] + (8 - (sq >> 3));
const moveUCI = m => sqName(m.from) + sqName(m.to) + (m.promo ? 'pnbrqk'[m.promo] : '');
const posKey = pos => pos.b.join(',') + '|' + pos.turn + '|' + pos.castle + '|' + pos.ep;

function toSAN(pos, m) {
  const piece = Math.abs(pos.b[m.from]);
  let s;
  if (m.castle) s = (m.to & 7) === 6 ? 'O-O' : 'O-O-O';
  else if (piece === P) {
    s = m.cap ? FILES[m.from & 7] + 'x' : '';
    s += sqName(m.to);
    if (m.promo) s += '=' + LET[m.promo];
  } else {
    s = LET[piece];
    const rivals = legalMoves(pos).filter(o =>
      o.to === m.to && o.from !== m.from && Math.abs(pos.b[o.from]) === piece);
    if (rivals.length) {
      if (!rivals.some(o => (o.from & 7) === (m.from & 7))) s += FILES[m.from & 7];
      else if (!rivals.some(o => (o.from >> 3) === (m.from >> 3))) s += (8 - (m.from >> 3));
      else s += sqName(m.from);
    }
    if (m.cap) s += 'x';
    s += sqName(m.to);
  }
  const nx = apply(pos, m);
  if (inCheck(nx)) s += legalMoves(nx).length ? '+' : '#';
  return s;
}

function insufficient(b) {
  const rest = [];
  for (let i = 0; i < 64; i++) { const t = Math.abs(b[i]); if (t && t !== K) rest.push(t); }
  if (rest.length === 0) return true;
  return rest.length === 1 && (rest[0] === N || rest[0] === B);
}

/** Can `color` still force mate with the material on the board? */
function canMate(b, color) {
  let minors = 0;
  for (let i = 0; i < 64; i++) {
    const p = b[i];
    if (!p || Math.sign(p) !== color) continue;
    const t = Math.abs(p);
    if (t === P || t === R || t === Q) return true;
    if (t === N || t === B) minors++;
  }
  return minors >= 2;
}

function status(pos, keys) {
  const legal = legalMoves(pos), chk = inCheck(pos);
  if (!legal.length) return chk
    ? { over: true, winner: -pos.turn, reason: 'checkmate' }
    : { over: true, winner: 0, reason: 'stalemate' };
  if (pos.half >= 100) return { over: true, winner: 0, reason: '50-move rule' };
  if (insufficient(pos.b)) return { over: true, winner: 0, reason: 'insufficient material' };
  if (keys && keys.length) {
    const last = keys[keys.length - 1];
    let n = 0;
    for (const k of keys) if (k === last) n++;
    if (n >= 3) return { over: true, winner: 0, reason: 'threefold repetition' };
  }
  return { over: false, check: chk };
}

/** Find the legal move matching a UCI string, or null. */
function findMove(pos, uci) {
  const want = String(uci || '').trim().toLowerCase();
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(want)) return null;
  for (const m of legalMoves(pos)) if (moveUCI(m) === want) return m;
  return null;
}

function perft(pos, d) {
  if (d === 0) return 1;
  let n = 0;
  for (const m of legalMoves(pos)) n += perft(apply(pos, m), d - 1);
  return n;
}

const Rules = { START, makePos, legalMoves, apply, inCheck, status, toSAN, moveUCI, sqName, posKey, findMove, canMate, perft };
export default Rules;
