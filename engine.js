/* Chess Brawlers engine: rules, move generation, alpha-beta search, SAN.
   License-clean (written from scratch). Works in Node and the browser. */
(function (root) {
'use strict';

const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const VAL = [0, 100, 320, 330, 500, 900, 20000];
const INF = 1000000, MATE = 100000;

const PAWN_T = [
  0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5,
  0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0];
const KNIGHT_P = [
  -50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30,
  -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50];
const BISHOP_P = [
  -20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10,
  -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20];
const ROOK_P = [
  0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5,
  -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0];
const QUEEN_P = [
  -20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5,
  0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20];
const KING_M = [
  -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30,
  -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10,
  20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20];
const KING_E = [
  -50,-40,-30,-20,-20,-30,-40,-50, -30,-20,-10,0,0,-10,-20,-30, -30,-10,20,30,30,20,-10,-30,
  -30,-10,30,40,40,30,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,20,30,30,20,-10,-30,
  -30,-30,0,0,0,0,-30,-30, -50,-30,-30,-30,-30,-30,-30,-50];
const PST = [null, PAWN_T, KNIGHT_P, BISHOP_P, ROOK_P, QUEEN_P, KING_M];


// Tapered evaluation tables (PeSTO, a8..h8 first, White's point of view)
const MG_VAL = [0, 82, 337, 365, 477, 1025, 0], EG_VAL = [0, 94, 281, 297, 512, 936, 0];
const PHASE_INC = [0, 0, 1, 1, 2, 4, 0];
const MG_T = [null,
[0,0,0,0,0,0,0,0,98,134,61,95,68,126,34,-11,-6,7,26,31,65,56,25,-20,-14,13,6,21,23,12,17,-23,-27,-2,-5,12,17,6,10,-25,-26,-4,-4,-10,3,3,33,-12,-35,-1,-20,-23,-15,24,38,-22,0,0,0,0,0,0,0,0],
[-167,-89,-34,-49,61,-97,-15,-107,-73,-41,72,36,23,62,7,-17,-47,60,37,65,84,129,73,44,-9,17,19,53,37,69,18,22,-13,4,16,13,28,19,21,-8,-23,-9,12,10,19,17,25,-16,-29,-53,-12,-3,-1,18,-14,-19,-105,-21,-58,-33,-17,-28,-19,-23],
[-29,4,-82,-37,-25,-42,7,-8,-26,16,-18,-13,30,59,18,-47,-16,37,43,40,35,50,37,-2,-4,5,19,50,37,37,7,-2,-6,13,13,26,34,12,10,4,0,15,15,15,14,27,18,10,4,15,16,0,7,21,33,1,-33,-3,-14,-21,-13,-12,-39,-21],
[32,42,32,51,63,9,31,43,27,32,58,62,80,67,26,44,-5,19,26,36,17,45,61,16,-24,-11,7,26,24,35,-8,-20,-36,-26,-12,-1,9,-7,6,-23,-45,-25,-16,-17,3,0,-5,-33,-44,-16,-20,-9,-1,11,-6,-71,-19,-13,1,17,16,7,-37,-26],
[-28,0,29,12,59,44,43,45,-24,-39,-5,1,-16,57,28,54,-13,-17,7,8,29,56,47,57,-27,-27,-16,-16,-1,17,-2,1,-9,-26,-9,-10,-2,-4,3,-3,-14,2,-11,-2,-5,2,14,5,-35,-8,11,2,8,15,-3,1,-1,-18,-9,10,-15,-25,-31,-50],
[-65,23,16,-15,-56,-34,2,13,29,-1,-20,-7,-8,-4,-38,-29,-9,24,2,-16,-20,6,22,-22,-17,-20,-12,-27,-30,-25,-14,-36,-49,-1,-27,-39,-46,-44,-33,-51,-14,-14,-22,-46,-44,-30,-15,-27,1,7,-8,-64,-43,-16,9,8,-15,36,12,-54,8,-28,24,14]];
const EG_T = [null,
[0,0,0,0,0,0,0,0,178,173,158,134,147,132,165,187,94,100,85,67,56,53,82,84,32,24,13,5,-2,4,17,17,13,9,-3,-7,-7,-8,3,-1,4,7,-6,1,0,-5,-1,-8,13,8,8,10,13,0,2,-7,0,0,0,0,0,0,0,0],
[-58,-38,-13,-28,-31,-27,-63,-99,-25,-8,-25,-2,-9,-25,-24,-52,-24,-20,10,9,-1,-9,-19,-41,-17,3,22,22,22,11,8,-18,-18,-6,16,25,16,17,4,-18,-23,-3,-1,15,10,-3,-20,-22,-42,-20,-10,-5,-2,-20,-23,-44,-29,-51,-23,-15,-22,-18,-50,-64],
[-14,-21,-11,-8,-7,-9,-17,-24,-8,-4,7,-12,-3,-13,-4,-14,2,-8,0,-1,-2,6,0,4,-3,9,12,9,14,10,3,2,-6,3,13,19,7,10,-3,-9,-12,-3,8,10,13,3,-7,-15,-14,-18,-7,-1,4,-9,-15,-27,-23,-9,-23,-5,-9,-16,-5,-17],
[13,10,18,15,12,12,8,5,11,13,13,11,-3,3,8,3,7,7,7,5,4,-3,-5,-3,4,3,13,1,2,1,-1,2,3,5,8,4,-5,-6,-8,-11,-4,0,-5,-1,-7,-12,-8,-16,-6,-6,0,2,-9,-9,-11,-3,-9,2,3,-1,-5,-13,4,-20],
[-9,22,22,27,27,19,10,20,-17,20,32,41,58,25,30,0,-20,6,9,49,47,35,19,9,3,22,24,45,57,40,57,36,-18,28,19,47,31,34,39,23,-16,-27,15,6,9,17,10,5,-22,-23,-30,-16,-16,-23,-36,-32,-33,-28,-22,-43,-5,-32,-20,-41],
[-74,-35,-18,-18,-11,15,4,-17,-12,17,14,17,17,38,23,11,10,17,23,15,20,45,44,13,-8,22,24,27,26,33,26,3,-18,-4,21,24,27,23,9,-11,-19,-3,11,21,23,16,7,-9,-27,-11,4,13,14,4,-5,-17,-53,-34,-21,-11,-28,-14,-24,-43]];
// signed, material-included tables indexed by pidx (1..6 white, 7..12 black)
const MGS = [], EGS = [];
for (let i = 0; i < 13; i++) { MGS.push(new Int16Array(64)); EGS.push(new Int16Array(64)); }
for (let t = 1; t <= 6; t++) for (let sq = 0; sq < 64; sq++) {
  MGS[t][sq] = MG_VAL[t] + MG_T[t][sq]; EGS[t][sq] = EG_VAL[t] + EG_T[t][sq];
  MGS[6 + t][sq] = -(MG_VAL[t] + MG_T[t][sq ^ 56]); EGS[6 + t][sq] = -(EG_VAL[t] + EG_T[t][sq ^ 56]);
}
const KNIGHT_T = [], KING_T = [];
const KD = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
const KGD = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
const DIAG = [[-1,-1],[-1,1],[1,-1],[1,1]], ORTH = [[-1,0],[1,0],[0,-1],[0,1]];
const ALLD = DIAG.concat(ORTH);
for (let sq = 0; sq < 64; sq++) {
  const r = sq >> 3, c = sq & 7;
  KNIGHT_T[sq] = []; KING_T[sq] = [];
  for (const d of KD) { const rr = r + d[0], cc = c + d[1]; if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) KNIGHT_T[sq].push(rr * 8 + cc); }
  for (const d of KGD) { const rr = r + d[0], cc = c + d[1]; if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) KING_T[sq].push(rr * 8 + cc); }
}
const CR = new Array(64).fill(15);
CR[60] = 12; CR[63] = 14; CR[56] = 13; CR[4] = 3; CR[7] = 11; CR[0] = 7;

// Zobrist hashing (two 32-bit halves: h1 indexes the table, h2 verifies)
let seed = 0x9E3779B9 | 0;
function rnd() { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0; }
const ZA = [], ZB = [];
for (let i = 0; i < 13; i++) { ZA.push(new Int32Array(64)); ZB.push(new Int32Array(64)); for (let s = 0; s < 64; s++) { ZA[i][s] = rnd(); ZB[i][s] = rnd(); } }
const ZCA = new Int32Array(16), ZCB = new Int32Array(16), ZEA = new Int32Array(8), ZEB = new Int32Array(8);
for (let i = 0; i < 16; i++) { ZCA[i] = rnd(); ZCB[i] = rnd(); }
for (let i = 0; i < 8; i++) { ZEA[i] = rnd(); ZEB[i] = rnd(); }
const ZSA = rnd(), ZSB = rnd();
function pidx(p) { return p > 0 ? p : 6 - p; }
function computeHash(pos) {
  let a = 0, b = 0;
  for (let sq = 0; sq < 64; sq++) { const p = pos.b[sq]; if (p) { a ^= ZA[pidx(p)][sq]; b ^= ZB[pidx(p)][sq]; } }
  a ^= ZCA[pos.castle]; b ^= ZCB[pos.castle];
  if (pos.ep >= 0) { a ^= ZEA[pos.ep & 7]; b ^= ZEB[pos.ep & 7]; }
  if (pos.turn === -1) { a ^= ZSA; b ^= ZSB; }
  pos.h1 = a; pos.h2 = b;
}

function makePos(fen) {
  const pos = { b: new Int8Array(64), turn: 1, castle: 0, ep: -1, half: 0, full: 1, stack: [], k: [60, 4], h1: 0, h2: 0, hist: [], mg: 0, eg: 0, phase: 0, ph: 0, cnt: new Int8Array(13) };
  const parts = (fen || START).split(' ');
  let i = 0;
  for (const ch of parts[0]) {
    if (ch === '/') continue;
    if (ch >= '1' && ch <= '8') { i += +ch; continue; }
    const lower = ch.toLowerCase();
    const type = 'pnbrqk'.indexOf(lower) + 1;
    const color = ch === lower ? -1 : 1;
    pos.b[i] = color * type;
    if (type === K) pos.k[color === 1 ? 0 : 1] = i;
    i++;
  }
  pos.turn = parts[1] === 'b' ? -1 : 1;
  const cs = parts[2] || '-';
  pos.castle = (cs.includes('K') ? 1 : 0) | (cs.includes('Q') ? 2 : 0) | (cs.includes('k') ? 4 : 0) | (cs.includes('q') ? 8 : 0);
  if (parts[3] && parts[3] !== '-') pos.ep = (8 - +parts[3][1]) * 8 + (parts[3].charCodeAt(0) - 97);
  pos.half = +(parts[4] || 0);
  pos.full = +(parts[5] || 1);
  computeHash(pos); computeEval(pos); pos.hist.push(pos.h1);
  return pos;
}

function computeEval(pos) {
  let mg = 0, eg = 0, ph = 0, pk = 0;
  pos.cnt.fill(0);
  for (let sq = 0; sq < 64; sq++) {
    const p = pos.b[sq]; if (!p) continue;
    const i = pidx(p);
    mg += MGS[i][sq]; eg += EGS[i][sq]; ph += PHASE_INC[p > 0 ? p : -p]; pos.cnt[i]++;
    if (p === P || p === -P) pk ^= ZA[i][sq];
  }
  pos.mg = mg; pos.eg = eg; pos.phase = ph; pos.ph = pk;
}

function attacked(pos, sq, by) {
  const b = pos.b, r = sq >> 3, c = sq & 7;
  const pr = by === 1 ? r + 1 : r - 1;
  if (pr >= 0 && pr < 8) {
    if (c > 0 && b[pr * 8 + c - 1] === by * P) return true;
    if (c < 7 && b[pr * 8 + c + 1] === by * P) return true;
  }
  const kn = KNIGHT_T[sq];
  for (let i = 0; i < kn.length; i++) if (b[kn[i]] === by * N) return true;
  const kg = KING_T[sq];
  for (let i = 0; i < kg.length; i++) if (b[kg[i]] === by * K) return true;
  for (let d = 0; d < 4; d++) {
    const dr = DIAG[d][0], dc = DIAG[d][1];
    let rr = r + dr, cc = c + dc;
    while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
      const p = b[rr * 8 + cc];
      if (p !== 0) { if (p === by * B || p === by * Q) return true; break; }
      rr += dr; cc += dc;
    }
  }
  for (let d = 0; d < 4; d++) {
    const dr = ORTH[d][0], dc = ORTH[d][1];
    let rr = r + dr, cc = c + dc;
    while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
      const p = b[rr * 8 + cc];
      if (p !== 0) { if (p === by * R || p === by * Q) return true; break; }
      rr += dr; cc += dc;
    }
  }
  return false;
}

function inCheck(pos) { return attacked(pos, pos.k[pos.turn === 1 ? 0 : 1], -pos.turn); }

// move = from | to<<6 | promo<<12 | flags<<15 ; flags: 1 capture, 2 en passant, 4 castle, 8 double push
function gen(pos, capsOnly) {
  const b = pos.b, us = pos.turn, mv = [];
  for (let sq = 0; sq < 64; sq++) {
    const p = b[sq];
    if (p === 0 || (p > 0 ? 1 : -1) !== us) continue;
    const t = p > 0 ? p : -p, r = sq >> 3, c = sq & 7;
    if (t === P) {
      const dir = us === 1 ? -8 : 8, to = sq + dir;
      const promoFrom = us === 1 ? 1 : 6, startRow = us === 1 ? 6 : 1;
      const isPromo = r === promoFrom;
      if (b[to] === 0) {
        if (isPromo) {
          mv.push(sq | to << 6 | Q << 12);
          if (!capsOnly) mv.push(sq | to << 6 | R << 12, sq | to << 6 | B << 12, sq | to << 6 | N << 12);
        } else if (!capsOnly) {
          mv.push(sq | to << 6);
          if (r === startRow && b[to + dir] === 0) mv.push(sq | (to + dir) << 6 | 8 << 15);
        }
      }
      for (let dc = -1; dc <= 1; dc += 2) {
        const nc = c + dc;
        if (nc < 0 || nc > 7) continue;
        const t2 = to + dc, tg = b[t2];
        if (tg !== 0 && (tg > 0 ? 1 : -1) !== us) {
          if (isPromo) mv.push(sq | t2 << 6 | Q << 12 | 1 << 15, sq | t2 << 6 | R << 12 | 1 << 15, sq | t2 << 6 | B << 12 | 1 << 15, sq | t2 << 6 | N << 12 | 1 << 15);
          else mv.push(sq | t2 << 6 | 1 << 15);
        } else if (tg === 0 && t2 === pos.ep) {
          mv.push(sq | t2 << 6 | 3 << 15);
        }
      }
    } else if (t === N || t === K) {
      const tb = t === N ? KNIGHT_T[sq] : KING_T[sq];
      for (let i = 0; i < tb.length; i++) {
        const t2 = tb[i], tg = b[t2];
        if (tg === 0) { if (!capsOnly) mv.push(sq | t2 << 6); }
        else if ((tg > 0 ? 1 : -1) !== us) mv.push(sq | t2 << 6 | 1 << 15);
      }
      if (t === K && !capsOnly) {
        if (us === 1 && sq === 60) {
          if ((pos.castle & 1) && b[61] === 0 && b[62] === 0 && b[63] === R && !attacked(pos, 60, -1) && !attacked(pos, 61, -1) && !attacked(pos, 62, -1)) mv.push(60 | 62 << 6 | 4 << 15);
          if ((pos.castle & 2) && b[59] === 0 && b[58] === 0 && b[57] === 0 && b[56] === R && !attacked(pos, 60, -1) && !attacked(pos, 59, -1) && !attacked(pos, 58, -1)) mv.push(60 | 58 << 6 | 4 << 15);
        } else if (us === -1 && sq === 4) {
          if ((pos.castle & 4) && b[5] === 0 && b[6] === 0 && b[7] === -R && !attacked(pos, 4, 1) && !attacked(pos, 5, 1) && !attacked(pos, 6, 1)) mv.push(4 | 6 << 6 | 4 << 15);
          if ((pos.castle & 8) && b[3] === 0 && b[2] === 0 && b[1] === 0 && b[0] === -R && !attacked(pos, 4, 1) && !attacked(pos, 3, 1) && !attacked(pos, 2, 1)) mv.push(4 | 2 << 6 | 4 << 15);
        }
      }
    } else {
      const dirs = t === B ? DIAG : t === R ? ORTH : ALLD;
      for (let d = 0; d < dirs.length; d++) {
        const dr = dirs[d][0], dc = dirs[d][1];
        let rr = r + dr, cc = c + dc;
        while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
          const t2 = rr * 8 + cc, tg = b[t2];
          if (tg === 0) { if (!capsOnly) mv.push(sq | t2 << 6); }
          else { if ((tg > 0 ? 1 : -1) !== us) mv.push(sq | t2 << 6 | 1 << 15); break; }
          rr += dr; cc += dc;
        }
      }
    }
  }
  return mv;
}

function make(pos, m) {
  const from = m & 63, to = (m >> 6) & 63, promo = (m >> 12) & 7, flag = m >> 15;
  const b = pos.b, piece = b[from], color = pos.turn, ap = piece > 0 ? piece : -piece;
  const oc = pos.castle, oep = pos.ep;
  let cap = b[to], capSq = to;
  const rec = [m, cap, pos.castle, pos.ep, pos.half, pos.h1, pos.h2, pos.mg, pos.eg, pos.phase, pos.ph];
  let mg = pos.mg, eg = pos.eg, ph = pos.ph;
  const ip = pidx(piece);
  mg -= MGS[ip][from]; eg -= EGS[ip][from]; if (ap === P) ph ^= ZA[ip][from];
  pos.stack.push(rec);
  let a = pos.h1, h = pos.h2;
  a ^= ZA[pidx(piece)][from]; h ^= ZB[pidx(piece)][from];
  b[to] = piece; b[from] = 0;
  if (flag & 2) { capSq = to + (color === 1 ? 8 : -8); cap = b[capSq]; rec[1] = cap; b[capSq] = 0; }
  if (cap) { const ic = pidx(cap); a ^= ZA[ic][capSq]; h ^= ZB[ic][capSq]; mg -= MGS[ic][capSq]; eg -= EGS[ic][capSq]; pos.phase -= PHASE_INC[cap > 0 ? cap : -cap]; pos.cnt[ic]--; if (cap === P || cap === -P) ph ^= ZA[ic][capSq]; }
  if (promo) { b[to] = color * promo; pos.cnt[ip]--; pos.cnt[pidx(b[to])]++; pos.phase += PHASE_INC[promo]; }
  const it = pidx(b[to]);
  a ^= ZA[it][to]; h ^= ZB[it][to]; mg += MGS[it][to]; eg += EGS[it][to]; if (!promo && ap === P) ph ^= ZA[it][to];
  if (flag & 4) {
    let rf = -1, rt = -1;
    if (to === 62) { rf = 63; rt = 61; } else if (to === 58) { rf = 56; rt = 59; } else if (to === 6) { rf = 7; rt = 5; } else if (to === 2) { rf = 0; rt = 3; }
    b[rt] = b[rf]; b[rf] = 0;
    const ri = pidx(color * R);
    a ^= ZA[ri][rf] ^ ZA[ri][rt]; h ^= ZB[ri][rf] ^ ZB[ri][rt]; mg += MGS[ri][rt] - MGS[ri][rf]; eg += EGS[ri][rt] - EGS[ri][rf];
  }
  if (ap === K) pos.k[color === 1 ? 0 : 1] = to;
  pos.castle &= CR[from] & CR[to];
  pos.ep = (flag & 8) ? (from + to) >> 1 : -1;
  a ^= ZCA[oc] ^ ZCA[pos.castle]; h ^= ZCB[oc] ^ ZCB[pos.castle];
  if (oep >= 0) { a ^= ZEA[oep & 7]; h ^= ZEB[oep & 7]; }
  if (pos.ep >= 0) { a ^= ZEA[pos.ep & 7]; h ^= ZEB[pos.ep & 7]; }
  a ^= ZSA; h ^= ZSB;
  pos.h1 = a; pos.h2 = h; pos.hist.push(a); pos.mg = mg; pos.eg = eg; pos.ph = ph;
  pos.half = (ap === P || cap !== 0) ? 0 : pos.half + 1;
  if (color === -1) pos.full++;
  pos.turn = -color;
}

function unmake(pos) {
  const rec = pos.stack.pop();
  const m = rec[0], cap = rec[1];
  pos.turn = -pos.turn;
  const color = pos.turn, b = pos.b;
  if (color === -1) pos.full--;
  const from = m & 63, to = (m >> 6) & 63, promo = (m >> 12) & 7, flag = m >> 15;
  let piece = b[to];
  if (promo) piece = color * P;
  b[from] = piece;
  if (flag & 2) { b[to] = 0; b[to + (color === 1 ? 8 : -8)] = cap; } else b[to] = cap;
  if (flag & 4) {
    if (to === 62) { b[63] = b[61]; b[61] = 0; }
    else if (to === 58) { b[56] = b[59]; b[59] = 0; }
    else if (to === 6) { b[7] = b[5]; b[5] = 0; }
    else if (to === 2) { b[0] = b[3]; b[3] = 0; }
  }
  if ((piece > 0 ? piece : -piece) === K) pos.k[color === 1 ? 0 : 1] = from;
  pos.castle = rec[2]; pos.ep = rec[3]; pos.half = rec[4]; pos.h1 = rec[5]; pos.h2 = rec[6]; pos.hist.pop(); pos.mg = rec[7]; pos.eg = rec[8]; pos.phase = rec[9]; pos.ph = rec[10];
  if (cap) pos.cnt[pidx(cap)]++;
  if (promo) { pos.cnt[pidx(color * promo)]--; pos.cnt[pidx(color * P)]++; }
}

function legalMoves(pos) {
  const ms = gen(pos, false), out = [], us = pos.turn, ki = us === 1 ? 0 : 1;
  for (let i = 0; i < ms.length; i++) {
    make(pos, ms[i]);
    if (!attacked(pos, pos.k[ki], -us)) out.push(ms[i]);
    unmake(pos);
  }
  return out;
}

function perft(pos, d) {
  if (d === 0) return 1;
  let n = 0;
  const ms = legalMoves(pos);
  for (const m of ms) { make(pos, m); n += perft(pos, d - 1); unmake(pos); }
  return n;
}

// pawn structure (cached by pawn-only hash)
const PH_SIZE = 1 << 14, PH_MASK = PH_SIZE - 1;
const phKey = new Int32Array(PH_SIZE), phMg = new Int16Array(PH_SIZE), phEg = new Int16Array(PH_SIZE), phOk = new Uint8Array(PH_SIZE);
const PASS_MG = [0, 5, 10, 15, 25, 45, 70, 0], PASS_EG = [0, 10, 18, 30, 55, 95, 150, 0];
const wFiles = new Int8Array(8), bFiles = new Int8Array(8), wMost = new Int8Array(8), bMost = new Int8Array(8);
function pawnEval(pos) {
  const i = pos.ph & PH_MASK;
  if (phOk[i] && phKey[i] === pos.ph) return i;
  const b = pos.b;
  wFiles.fill(0); bFiles.fill(0); wMost.fill(8); bMost.fill(-1);
  // wMost[f]: smallest row index (most advanced) white pawn; bMost: largest row (most advanced) black pawn
  const wLeast = new Int8Array(8).fill(-1), bLeast = new Int8Array(8).fill(8);
  for (let sq = 8; sq < 56; sq++) {
    const p = b[sq], f = sq & 7, r = sq >> 3;
    if (p === P) { wFiles[f]++; if (r < wMost[f]) wMost[f] = r; if (r > wLeast[f]) wLeast[f] = r; }
    else if (p === -P) { bFiles[f]++; if (r > bMost[f]) bMost[f] = r; if (r < bLeast[f]) bLeast[f] = r; }
  }
  let mg = 0, eg = 0;
  for (let sq = 8; sq < 56; sq++) {
    const p = b[sq]; if (p !== P && p !== -P) continue;
    const f = sq & 7, r = sq >> 3;
    if (p === P) {
      const iso = (f === 0 || !wFiles[f - 1]) && (f === 7 || !wFiles[f + 1]);
      if (iso) { mg -= 10; eg -= 14; }
      // passed: no black pawn ahead (smaller row) on f-1..f+1
      let passed = true;
      for (let df = -1; df <= 1 && passed; df++) { const ff = f + df; if (ff < 0 || ff > 7) continue; if (bLeast[ff] < r) passed = false; }
      if (passed && r === wMost[f]) { const rr = 7 - r; mg += PASS_MG[rr]; eg += PASS_EG[rr]; }
    } else {
      const iso = (f === 0 || !bFiles[f - 1]) && (f === 7 || !bFiles[f + 1]);
      if (iso) { mg += 10; eg += 14; }
      let passed = true;
      for (let df = -1; df <= 1 && passed; df++) { const ff = f + df; if (ff < 0 || ff > 7) continue; if (wLeast[ff] > r) passed = false; }
      if (passed && r === bMost[f]) { const rr = r; mg -= PASS_MG[rr]; eg -= PASS_EG[rr]; }
    }
  }
  for (let f = 0; f < 8; f++) {
    if (wFiles[f] > 1) { mg -= 12 * (wFiles[f] - 1); eg -= 20 * (wFiles[f] - 1); }
    if (bFiles[f] > 1) { mg += 12 * (bFiles[f] - 1); eg += 20 * (bFiles[f] - 1); }
  }
  phKey[i] = pos.ph; phMg[i] = mg; phEg[i] = eg; phOk[i] = 1;
  return i;
}
function kingShield(pos, color) {
  const k = pos.k[color === 1 ? 0 : 1], kf = k & 7, kr = k >> 3, b = pos.b, dir = color === 1 ? -1 : 1;
  let s = 0;
  for (let df = -1; df <= 1; df++) {
    const f = kf + df; if (f < 0 || f > 7) continue;
    const r1 = kr + dir, r2 = kr + 2 * dir;
    if (r1 >= 0 && r1 < 8 && b[r1 * 8 + f] === color * P) s += 12;
    else if (r2 >= 0 && r2 < 8 && b[r2 * 8 + f] === color * P) s += 6;
    else s -= 10;
  }
  return s;
}

// ---------- play styles ----------
const STYLES = {
  adaptive: { att: 1.0, mob: 1.0, contempt: 25, book: { wild: 1.5, attack: 2, solid: 2 } },
  attacker: { att: 1.6, mob: 1.0, contempt: 45, book: { wild: 2, attack: 5, solid: 0.6 } },
  gambit:   { att: 1.4, mob: 1.1, contempt: 60, book: { wild: 7, attack: 2, solid: 0.2 } },
  solid:    { att: 0.8, mob: 1.1, contempt: 5,  book: { wild: 0.2, attack: 1, solid: 5 } }
};
let ATT_W = 1, MOB_W = 1, CONTEMPT = 0, ROOT_SIDE = 1, TRADE_W = 0, SALT = 0;
function drawScore(pos) { return pos.turn === ROOT_SIDE ? -CONTEMPT : CONTEMPT; }
// king hunt: reward heavy pieces that close in on the enemy king (cheap, scaled by style)
const TROP = [0, 0, 3, 2, 2, 5, 0];
const DIST = [];
for (let a = 0; a < 64; a++) { DIST.push(new Int8Array(64)); for (let c = 0; c < 64; c++) DIST[a][c] = Math.max(Math.abs((a >> 3) - (c >> 3)), Math.abs((a & 7) - (c & 7))); }
function kingHunt(pos) {
  const b = pos.b, wk = pos.k[0], bk = pos.k[1];
  let s = 0;
  for (let sq = 0; sq < 64; sq++) {
    const p = b[sq]; if (!p) continue;
    if (p > 1 && p < 6) s += TROP[p] * (7 - DIST[sq][bk]);
    else if (p < -1 && p > -6) s -= TROP[-p] * (7 - DIST[sq][wk]);
  }
  return s;
}

function evaluate(pos) {
  const pi = pawnEval(pos), c = pos.cnt;
  let mg = pos.mg + phMg[pi], eg = pos.eg + phEg[pi];
  if (c[3] >= 2) { mg += 30; eg += 50; }
  if (c[9] >= 2) { mg -= 30; eg -= 50; }
  mg += kingShield(pos, 1) - kingShield(pos, -1);
  if (ATT_W) mg += kingHunt(pos) * ATT_W;
  let ph = pos.phase; if (ph > 24) ph = 24;
  let s = ((mg * ph + eg * (24 - ph)) / 24) | 0;
  // drawish: no pawns and small material edge
  if (!c[1] && !c[7]) { const wm = c[2] * 3 + c[3] * 3 + c[4] * 5 + c[5] * 9, bm = c[8] * 3 + c[9] * 3 + c[10] * 5 + c[11] * 9; if (Math.abs(wm - bm) <= 3 && Math.max(wm, bm) <= 5) s = s >> 3; }
  // when clearly ahead, prefer trading pieces (simplify toward a won endgame)
  if (TRADE_W && Math.abs(s) > 150) s += (s > 0 ? 1 : -1) * (24 - ph) * TRADE_W;
  // tiny per-game, per-position salt so equal-looking plans vary between games
  if (SALT) s += ((pos.h2 ^ SALT) & 15) - 7;
  s += pos.turn === 1 ? 12 : -12;
  return pos.turn === 1 ? s : -s;
}

let nodes = 0, deadline = 0, stopped = false;
const killers = [];
for (let i = 0; i < 130; i++) killers.push([0, 0]);
const history = new Int32Array(4096);
const LMR = [];
for (let d = 0; d < 64; d++) { LMR.push(new Int8Array(64)); for (let n = 0; n < 64; n++) LMR[d][n] = d && n ? Math.floor(0.75 + Math.log(d) * Math.log(n) / 2.25) : 0; }
const TT_SIZE = 1 << 19, TT_MASK = TT_SIZE - 1;
const ttKey = new Int32Array(TT_SIZE), ttMove = new Int32Array(TT_SIZE), ttScore = new Int32Array(TT_SIZE), ttDepth = new Int8Array(TT_SIZE), ttFlag = new Int8Array(TT_SIZE);
// flag: 0 empty, 1 exact, 2 lower bound, 3 upper bound
function ttStore(pos, depth, score, flag, move, ply) {
  const i = pos.h1 & TT_MASK;
  if (ttFlag[i] && ttKey[i] === pos.h2 && ttDepth[i] > depth && flag !== 1) return;
  if (score > MATE - 1000) score += ply; else if (score < -MATE + 1000) score -= ply;
  ttKey[i] = pos.h2; ttMove[i] = move; ttScore[i] = score; ttDepth[i] = depth; ttFlag[i] = flag;
}

function orderMoves(pos, ms, ply, pv) {
  const b = pos.b, sc = [];
  for (let i = 0; i < ms.length; i++) {
    const m = ms[i], flag = m >> 15, promo = (m >> 12) & 7;
    let s;
    if (m === pv) s = 1e7;
    else if (flag & 1) {
      const victim = (flag & 2) ? P : Math.abs(b[(m >> 6) & 63]);
      const av = VAL[Math.abs(b[m & 63])];
      s = 1e5 + VAL[victim] * 10 - av / 10 + (promo ? 800 : 0);
      if (av > VAL[victim] + 50 && attacked(pos, (m >> 6) & 63, -pos.turn)) s -= 1e5 - 7500;
    } else if (promo) s = 9e4 + promo;
    else if (killers[ply] && killers[ply][0] === m) s = 9e3;
    else if (killers[ply] && killers[ply][1] === m) s = 8e3;
    else s = history[(m & 63) * 64 + ((m >> 6) & 63)];
    sc.push([s, m]);
  }
  sc.sort((x, y) => y[0] - x[0]);
  return sc.map(x => x[1]);
}

function quiesce(pos, alpha, beta, ply) {
  if ((++nodes & 2047) === 0 && Date.now() > deadline) stopped = true;
  if (stopped) return 0;
  const us0 = pos.turn, ki0 = us0 === 1 ? 0 : 1;
  if (ply < 40 && attacked(pos, pos.k[ki0], -us0)) {
    // in check: no standing pat, every evasion is searched so mates are seen
    const ms = orderMoves(pos, gen(pos, false), ply, 0);
    let legal = 0;
    for (let i = 0; i < ms.length; i++) {
      make(pos, ms[i]);
      if (attacked(pos, pos.k[ki0], -us0)) { unmake(pos); continue; }
      legal++;
      const s = -quiesce(pos, -beta, -alpha, ply + 1);
      unmake(pos);
      if (stopped) return 0;
      if (s >= beta) return beta;
      if (s > alpha) alpha = s;
    }
    return legal ? alpha : -MATE + ply;
  }
  const stand = evaluate(pos);
  if (stand >= beta) return beta;
  if (stand > alpha) alpha = stand;
  const us = pos.turn, ki = us === 1 ? 0 : 1;
  const ms = orderMoves(pos, gen(pos, true), ply, 0);
  for (let i = 0; i < ms.length; i++) {
    const m = ms[i];
    // delta pruning: skip captures that cannot raise alpha
    if (!((m >> 12) & 7)) {
      const tsq = (m >> 6) & 63, v = (m >> 15) & 2 ? VAL[P] : VAL[Math.abs(pos.b[tsq])], av = VAL[Math.abs(pos.b[m & 63])];
      if (stand + v + 200 < alpha) continue;
      if (av > v + 50 && attacked(pos, tsq, -us)) continue;
    }
    make(pos, m);
    if (attacked(pos, pos.k[ki], -us)) { unmake(pos); continue; }
    const s = -quiesce(pos, -beta, -alpha, ply + 1);
    unmake(pos);
    if (stopped) return 0;
    if (s >= beta) return beta;
    if (s > alpha) alpha = s;
  }
  return alpha;
}

function hasPieces(pos) {
  const us = pos.turn, b = pos.b;
  for (let i = 0; i < 64; i++) { const p = b[i] * us; if (p >= 2 && p <= 5) return true; }
  return false;
}

function negamax(pos, depth, alpha, beta, ply, allowNull) {
  if (stopped) return 0;
  if ((++nodes & 2047) === 0 && Date.now() > deadline) { stopped = true; return 0; }
  if (ply > 0) {
    if (pos.half >= 100) return drawScore(pos);
    const hl = pos.hist.length, lim = hl - 1 - pos.half;
    for (let i = hl - 3; i >= 0 && i >= lim; i -= 2) if (pos.hist[i] === pos.h1) return drawScore(pos);
  }
  const us = pos.turn, ki = us === 1 ? 0 : 1;
  const chk = attacked(pos, pos.k[ki], -us);
  if (chk && ply < 60) depth++;
  if (depth <= 0) return quiesce(pos, alpha, beta, ply);
  const ti = pos.h1 & TT_MASK;
  let ttm = 0;
  if (ttFlag[ti] && ttKey[ti] === pos.h2) {
    ttm = ttMove[ti];
    if (ply > 0 && ttDepth[ti] >= depth) {
      let s = ttScore[ti];
      if (s > MATE - 1000) s -= ply; else if (s < -MATE + 1000) s += ply;
      const f = ttFlag[ti];
      if (f === 1 || (f === 2 && s >= beta) || (f === 3 && s <= alpha)) return s;
    }
  }
  const pvNode = beta - alpha > 1;
  const staticEval = chk ? -INF : evaluate(pos);
  // reverse futility: far above beta at shallow depth
  if (!pvNode && !chk && depth <= 4 && ply > 0 && Math.abs(beta) < MATE - 1000 && staticEval - 110 * depth >= beta) return staticEval;
  const futile = !pvNode && !chk && depth <= 2 && Math.abs(alpha) < MATE - 1000 && staticEval + 120 + 120 * depth <= alpha;
  // null-move pruning
  if (allowNull && !pvNode && !chk && depth >= 3 && ply > 0 && hasPieces(pos) && staticEval >= beta) {
    const oep = pos.ep, oh1 = pos.h1, oh2 = pos.h2;
    pos.h1 ^= ZSA ^ (oep >= 0 ? ZEA[oep & 7] : 0); pos.h2 ^= ZSB ^ (oep >= 0 ? ZEB[oep & 7] : 0);
    pos.ep = -1; pos.turn = -us; pos.hist.push(pos.h1);
    const Rn = depth > 6 ? 3 : 2;
    const s = -negamax(pos, depth - 1 - Rn, -beta, -beta + 1, ply + 1, false);
    pos.hist.pop(); pos.turn = us; pos.ep = oep; pos.h1 = oh1; pos.h2 = oh2;
    if (stopped) return 0;
    if (s >= beta) return beta;
  }
  const ms = orderMoves(pos, gen(pos, false), ply, ttm);
  const a0 = alpha;
  let legal = 0, best = -INF, bestM = 0;
  for (let i = 0; i < ms.length; i++) {
    const m = ms[i];
    const quiet = !((m >> 15) & 1) && !((m >> 12) & 7);
    make(pos, m);
    if (attacked(pos, pos.k[ki], -us)) { unmake(pos); continue; }
    legal++;
    const givesCheck = inCheck(pos);
    if (quiet && !givesCheck && legal > 1 && best > -MATE + 1000) {
      if (futile) { unmake(pos); continue; }
      if (!pvNode && !chk && depth <= 3 && legal > 4 + depth * depth * 2) { unmake(pos); continue; }
    }
    let s;
    if (legal === 1) s = -negamax(pos, depth - 1, -beta, -alpha, ply + 1, true);
    else {
      let r = 0;
      if (depth >= 3 && quiet && !chk && !givesCheck && legal > 2) {
        r = LMR[Math.min(depth, 63)][Math.min(legal, 63)];
        if (pvNode) r--;
        if (m === killers[ply][0] || m === killers[ply][1]) r--;
        if (r < 0) r = 0; if (r > depth - 2) r = depth - 2;
      }
      s = -negamax(pos, depth - 1 - r, -alpha - 1, -alpha, ply + 1, true);
      if (!stopped && r > 0 && s > alpha) s = -negamax(pos, depth - 1, -alpha - 1, -alpha, ply + 1, true);
      if (!stopped && s > alpha && s < beta) s = -negamax(pos, depth - 1, -beta, -alpha, ply + 1, true);
    }
    unmake(pos);
    if (stopped) return 0;
    if (s > best) { best = s; bestM = m; }
    if (s > alpha) {
      alpha = s;
      if (alpha >= beta) {
        if (quiet && ply < 128) {
          if (killers[ply][0] !== m) { killers[ply][1] = killers[ply][0]; killers[ply][0] = m; }
          const hi = (m & 63) * 64 + ((m >> 6) & 63);
          history[hi] += depth * depth;
          if (history[hi] > 7000) for (let j = 0; j < 4096; j++) history[j] >>= 1;
        }
        break;
      }
    }
  }
  if (legal === 0) return chk ? -MATE + ply : drawScore(pos);
  ttStore(pos, depth, best, best <= a0 ? 3 : best >= beta ? 2 : 1, bestM, ply);
  return best;
}

// [name, tag, uci line]  tag: wild = gambits/offbeat, attack = sharp main lines, solid = positional
const BOOK = [
["King's Gambit","wild","e2e4 e7e5 f2f4 e5f4 g1f3 g7g5 h2h4 g5g4 f3e5 g8f6 f1c4 d7d5"],
["King's Gambit: Falkbeer Countergambit","wild","e2e4 e7e5 f2f4 d7d5 e4d5 e5e4 d2d3 g8f6 d3e4 f6e4"],
["King's Gambit: Bishop's Gambit","wild","e2e4 e7e5 f2f4 e5f4 f1c4 d8h4 e1f1 b7b5"],
["Italian: Evans Gambit","wild","e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 b2b4 c5b4 c2c3 b4a5 d2d4 e5d4 e1g1"],
["Danish Gambit","wild","e2e4 e7e5 d2d4 e5d4 c2c3 d4c3 f1c4 c3b2 c1b2 d7d5 c4d5 g8f6"],
["Sicilian: Smith-Morra Gambit","wild","e2e4 c7c5 d2d4 c5d4 c2c3 d4c3 b1c3 b8c6 g1f3 d7d6 f1c4 e7e6 e1g1"],
["Vienna Gambit","wild","e2e4 e7e5 b1c3 g8f6 f2f4 d7d5 f4e5 f6e4 g1f3 f8e7"],
["Two Knights: Fried Liver Attack","wild","e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 f3g5 d7d5 e4d5 f6d5 g5f7 e8f7 d1f3 f7e6 b1c3"],
["Two Knights: Main Line","attack","e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 f3g5 d7d5 e4d5 c6a5 c4b5 c7c6 d5c6 b7c6 b5e2 h7h6"],
["Two Knights: Traxler Countergambit","wild","e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 f3g5 f8c5 g5f7 c5f2 e1f1 d8e7"],
["Scotch: Scotch Gambit","wild","e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f1c4 f8c5 e1g1 d7d6 c2c3"],
["Latvian Gambit","wild","e2e4 e7e5 g1f3 f7f5 f3e5 d8f6 d2d4 d7d6 e5c4 f5e4"],
["Halloween Gambit","wild","e2e4 e7e5 g1f3 b8c6 b1c3 g8f6 f3e5 c6e5 d2d4 e5g6 e4e5 f6g8"],
["Stafford Gambit","wild","e2e4 e7e5 g1f3 g8f6 f3e5 b8c6 e5c6 d7c6 d2d3 f8c5 c1g5"],
["Budapest Gambit","wild","d2d4 g8f6 c2c4 e7e5 d4e5 f6g4 c1f4 b8c6 g1f3 f8b4"],
["Queen's Gambit: Albin Countergambit","wild","d2d4 d7d5 c2c4 e7e5 d4e5 d5d4 g1f3 b8c6 g2g3 c8g4"],
["Benko Gambit","wild","d2d4 g8f6 c2c4 c7c5 d4d5 b7b5 c4b5 a7a6 b5a6 g7g6 b1c3 c8a6"],
["Blackmar-Diemer Gambit","wild","d2d4 d7d5 e2e4 d5e4 b1c3 g8f6 f2f3 e4f3 g1f3 c8g4"],
["From's Gambit","wild","f2f4 e7e5 f4e5 d7d6 e5d6 f8d6 g1f3 g7g5"],
["Ruy Lopez: Marshall Attack","wild","e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 f1e1 b7b5 a4b3 e8g8 c2c3 d7d5 e4d5 f6d5 f3e5 c6e5 e1e5 c7c6"],
["Scandinavian Defense","wild","e2e4 d7d5 e4d5 d8d5 b1c3 d5a5 d2d4 g8f6 g1f3 c8f5"],
["Alekhine's Defense","wild","e2e4 g8f6 e4e5 f6d5 d2d4 d7d6 g1f3 c8g4 f1e2 e7e6"],
["Sicilian: Dragon, Yugoslav Attack","attack","e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 g7g6 c1e3 f8g7 f2f3 e8g8 d1d2 b8c6 f1c4 c8d7"],
["Sicilian: Najdorf, English Attack","attack","e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6 c1e3 e7e5 d4b3 c8e6 f2f3"],
["Sicilian: Sveshnikov","attack","e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 g8f6 b1c3 e7e5 d4b5 d7d6 c1g5 a7a6 b5a3 b7b5"],
["Sicilian: Grand Prix Attack","attack","e2e4 c7c5 b1c3 b8c6 f2f4 g7g6 g1f3 f8g7 f1c4 e7e6 f4f5"],
["Pirc: Austrian Attack","attack","e2e4 d7d6 d2d4 g8f6 b1c3 g7g6 f2f4 f8g7 g1f3 e8g8 f1d3"],
["King's Indian: Classical","attack","d2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 g1f3 e8g8 f1e2 e7e5 e1g1 b8c6 d4d5 c6e7"],
["Dutch: Leningrad","attack","d2d4 f7f5 g2g3 g8f6 f1g2 g7g6 g1f3 f8g7 e1g1 e8g8 c2c4 d7d6"],
["Grunfeld: Exchange","attack","d2d4 g8f6 c2c4 g7g6 b1c3 d7d5 c4d5 f6d5 e2e4 d5c3 b2c3 f8g7"],
["Jobava London","attack","d2d4 d7d5 b1c3 g8f6 c1f4 c7c5 e2e3 c5d4 e3d4"],
["Queen's Gambit: Accepted","attack","d2d4 d7d5 c2c4 d5c4 e2e4 e7e5 g1f3 e5d4 f1c4"],
["French: Winawer","attack","e2e4 e7e6 d2d4 d7d5 b1c3 f8b4 e4e5 c7c5 a2a3 b4c3 b2c3 g8e7"],
["Ruy Lopez: Closed","solid","e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 f1e1 b7b5 a4b3 d7d6 c2c3 e8g8 h2h3"],
["Italian: Giuoco Pianissimo","solid","e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6 e1g1 e8g8"],
["Petrov Defense","solid","e2e4 e7e5 g1f3 g8f6 f3e5 d7d6 e5f3 f6e4 d2d4 d6d5 f1d3"],
["Caro-Kann","solid","e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 c8f5 e4g3 f5g6 h2h4 h7h6"],
["Queen's Gambit: Declined","solid","d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3 e8g8 g1f3 h7h6"],
["Queen's Gambit: Slav Defense","solid","d2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3 d5c4 a2a4 c8f5"],
["Nimzo-Indian","solid","d2d4 g8f6 c2c4 e7e6 b1c3 f8b4 d1c2 e8g8 a2a3 b4c3 c2c3"],
["London System","solid","d2d4 d7d5 c1f4 g8f6 e2e3 e7e6 g1f3 c7c5 c2c3 b8c6"],
["English Opening","solid","c2c4 e7e5 b1c3 g8f6 g1f3 b8c6 g2g3 d7d5 c4d5 f6d5"],
["Reti Opening","solid","g1f3 d7d5 g2g3 g8f6 f1g2 e7e6 e1g1 f8e7 d2d3"],
["Sicilian: Alapin","solid","e2e4 c7c5 c2c3 g8f6 e4e5 f6d5 d2d4 c5d4 g1f3"],
["Bird Opening","wild","f2f4 d7d5 g1f3 g8f6 e2e3 g7g6"]
];

const BOOK_SPLIT = BOOK.map(x => [x[0], x[1], x[2].split(' ')]);
function historyUCI(pos) { return pos.stack.map(r => moveUCI(r[0])); }
function openingName(pos) {
  const h = historyUCI(pos); if (h.length < 2) return '';
  const full = [];
  let best = '', bestLen = 0;
  for (const [name, , line] of BOOK_SPLIT) {
    let k = 0; while (k < h.length && k < line.length && line[k] === h[k]) k++;
    if (k === h.length) full.push(name);
    if (k > bestLen) { best = name; bestLen = k; }
  }
  if (full.length) {
    if (full.length === 1) return full[0];
    const fam = full.map(n => n.split(':')[0]);
    if (fam.every(f => f === fam[0])) return fam[0];
    return '';
  }
  return bestLen >= 4 ? best : '';
}
function bookMove(pos, style) {
  const h = historyUCI(pos), w = (STYLES[style] || STYLES.adaptive).book, cand = new Map();
  for (const [name, tag, line] of BOOK_SPLIT) {
    if (line.length <= h.length) continue;
    let ok = true; for (let i = 0; i < h.length; i++) if (line[i] !== h[i]) { ok = false; break; }
    if (!ok) continue;
    const u = line[h.length], c = cand.get(u) || { w: 0, name };
    c.w += w[tag] || 1; cand.set(u, c);
  }
  if (!cand.size) return null;
  let tot = 0; for (const c of cand.values()) tot += c.w;
  let r = Math.random() * tot;
  for (const [u, c] of cand) { r -= c.w; if (r <= 0) { const m = legalMoves(pos).find(x => moveUCI(x) === u); return m ? { move: m, name: c.name } : null; } }
  return null;
}

// opts: { depth, time (ms), noise, style: adaptive|attacker|gambit|solid, book: bool, seed: int }
function findBest(pos, opts) {
  opts = opts || {};
  const maxDepth = opts.depth || 4, noise = opts.noise || 0, budget = opts.time || 1000;
  const start = Date.now();
  nodes = 0; stopped = false;
  deadline = start + (noise > 0 ? 8000 : budget);
  for (let i = 0; i < 130; i++) { killers[i][0] = 0; killers[i][1] = 0; }
  history.fill(0);
  const st = STYLES[opts.style] || STYLES.adaptive;
  ATT_W = opts.att != null ? opts.att : st.att; MOB_W = opts.mobw != null ? opts.mobw : st.mob; CONTEMPT = opts.contempt != null ? opts.contempt : st.contempt; ROOT_SIDE = pos.turn; TRADE_W = 3; SALT = opts.seed || 0;
  if (opts.book !== false && pos.stack.length < 30) {
    const bm = bookMove(pos, opts.style);
    if (bm) return { move: bm.move, score: 0, depth: 0, nodes: 0, book: bm.name };
  }
  if (!opts.style || opts.style === 'adaptive') {
    // read the situation: losing -> complicate and avoid draws; winning -> simplify
    const se = evaluate(pos);
    if (se < -150) { CONTEMPT += 60; ATT_W *= 1.3; TRADE_W = 0; }
    else if (se > 150) { TRADE_W = 5; CONTEMPT += 20; }
  }
  let root = legalMoves(pos);
  if (root.length === 0) return { move: 0, score: inCheck(pos) ? -MATE : 0, depth: 0, nodes: 0 };
  if (root.length === 1 && noise === 0) return { move: root[0], score: evaluate(pos), depth: 0, nodes: 0 };
  if (noise > 0) {
    let bm = root[0], bs = -INF, bestRaw = 0;
    for (const m of root) {
      make(pos, m);
      const s = -negamax(pos, maxDepth - 1, -INF, INF, 1, true);
      unmake(pos);
      const noisy = s + (Math.random() * 2 - 1) * noise;
      if (noisy > bs) { bs = noisy; bm = m; bestRaw = s; }
    }
    return { move: bm, score: bestRaw, depth: maxDepth, nodes };
  }
  const ti = pos.h1 & TT_MASK;
  root = orderMoves(pos, root, 0, ttFlag[ti] && ttKey[ti] === pos.h2 ? ttMove[ti] : 0);
  let bestM = root[0], bestS = 0, done = 0;
  for (let d = 1; d <= maxDepth; d++) {
    root = [bestM].concat(root.filter(x => x !== bestM));
    let win = d >= 4 ? 35 : INF, lo = d >= 4 ? bestS - win : -INF, hi = d >= 4 ? bestS + win : INF;
    let curBest = 0, curScore = -INF;
    for (;;) {
      let alpha = lo; curBest = 0; curScore = -INF;
      for (let i = 0; i < root.length; i++) {
        const m = root[i];
        make(pos, m);
        let s;
        if (i === 0) s = -negamax(pos, d - 1, -hi, -alpha, 1, true);
        else {
          s = -negamax(pos, d - 1, -alpha - 1, -alpha, 1, true);
          if (!stopped && s > alpha && s < hi) s = -negamax(pos, d - 1, -hi, -alpha, 1, true);
        }
        unmake(pos);
        if (stopped) break;
        if (s > curScore) { curScore = s; curBest = m; if (s > alpha) alpha = s; }
        if (s >= hi) break;
      }
      if (stopped) break;
      if (curScore <= lo && lo > -INF) { win *= 3; lo = Math.max(-INF, curScore - win); if (win > 600) lo = -INF; continue; }
      if (curScore >= hi && hi < INF) { win *= 3; hi = Math.min(INF, curScore + win); if (win > 600) hi = INF; root = [curBest].concat(root.filter(x => x !== curBest)); continue; }
      break;
    }
    if (stopped) { if (curBest && curScore > bestS && done > 0 && curBest !== bestM) { /* partial iteration found a better move */ bestM = curBest; bestS = curScore; } break; }
    bestM = curBest; bestS = curScore; done = d;
    if (Math.abs(bestS) > MATE - 200) break;
    if (Date.now() - start > budget * 0.5) break;
  }
  return { move: bestM, score: bestS, depth: done, nodes };
}

const FILES = 'abcdefgh', LET = ' PNBRQK';
function sqName(sq) { return FILES[sq & 7] + (8 - (sq >> 3)); }
function moveUCI(m) { const p = (m >> 12) & 7; return sqName(m & 63) + sqName((m >> 6) & 63) + (p ? ' pnbrqk'[p] : ''); }

function toSAN(pos, m) {
  const from = m & 63, to = (m >> 6) & 63, promo = (m >> 12) & 7, flag = m >> 15;
  const piece = Math.abs(pos.b[from]);
  const legal = legalMoves(pos);
  let s;
  if (flag & 4) s = (to & 7) === 6 ? 'O-O' : 'O-O-O';
  else if (piece === P) {
    s = (flag & 1) ? FILES[from & 7] + 'x' : '';
    s += sqName(to);
    if (promo) s += '=' + LET[promo];
  } else {
    s = LET[piece];
    const others = legal.filter(o => o !== m && ((o >> 6) & 63) === to && Math.abs(pos.b[o & 63]) === piece);
    if (others.length) {
      const sameFile = others.some(o => (o & 7) === (from & 7));
      const sameRank = others.some(o => ((o & 63) >> 3) === (from >> 3));
      if (!sameFile) s += FILES[from & 7];
      else if (!sameRank) s += (8 - (from >> 3));
      else s += sqName(from);
    }
    if (flag & 1) s += 'x';
    s += sqName(to);
  }
  make(pos, m);
  if (inCheck(pos)) s += legalMoves(pos).length ? '+' : '#';
  unmake(pos);
  return s;
}

function posKey(pos) { return pos.b.join(',') + '|' + pos.turn + pos.castle + pos.ep; }

function insufficient(pos) {
  const pcs = [];
  for (let i = 0; i < 64; i++) { const t = Math.abs(pos.b[i]); if (t && t !== K) pcs.push(t); }
  if (pcs.length === 0) return true;
  if (pcs.length === 1 && (pcs[0] === N || pcs[0] === B)) return true;
  return false;
}

function status(pos, keys) {
  const legal = legalMoves(pos), chk = inCheck(pos);
  if (legal.length === 0) return chk ? { over: true, winner: -pos.turn, reason: 'checkmate', legal } : { over: true, winner: 0, reason: 'stalemate', legal };
  if (pos.half >= 100) return { over: true, winner: 0, reason: '50-move rule', legal };
  if (insufficient(pos)) return { over: true, winner: 0, reason: 'insufficient material', legal };
  if (keys && keys.length) {
    const k = keys[keys.length - 1]; let n = 0;
    for (const x of keys) if (x === k) n++;
    if (n >= 3) return { over: true, winner: 0, reason: 'threefold repetition', legal };
  }
  return { over: false, check: chk, legal };
}

const API = { START, MATE, BOOK, STYLES, openingName, bookMove, makePos, computeHash, computeEval, gen, legalMoves, make, unmake, attacked, inCheck, perft, evaluate, findBest, toSAN, moveUCI, sqName, posKey, status };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.ChessEngine = API;
})(typeof window !== 'undefined' ? window : this);
