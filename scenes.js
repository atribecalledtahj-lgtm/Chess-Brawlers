/* Chess Brawlers — the scene director.
   After every move it reads what actually happened on the board and names the
   moment, so the right anime scene plays instead of the same capture clip.
   Pure rules and material: no engine search, so it is safe in online games. */
(function (w) {
'use strict';

const VAL = [0, 1, 3, 3, 5, 9, 0];
const NAME = ['', 'ninja', 'dragon', 'samurai', 'sumo', 'kunoichi', 'emperor'];

/* Every moment the board can produce, most important first. The first one
   that matches wins, so checkmate beats a capture that happens to deliver it. */
const MOMENTS = [
  'checkmate', 'stalemate', 'resign', 'flag',
  'promotion', 'castle', 'enpassant',
  'sacrifice', 'queentrade', 'firstblood', 'revenge',
  'check', 'capture', 'quiet',
];

/**
 * @param m      engine move integer
 * @param before position BEFORE the move (not yet mutated)
 * @param after  position AFTER the move
 * @param st     engine status of `after`
 * @param info   { history, whiteMs, blackMs, ended }
 */
function classify(E, m, before, after, st, info) {
  info = info || {};
  const from = m & 63, to = (m >> 6) & 63, promo = (m >> 12) & 7, flag = m >> 15;
  const mover = Math.abs(before.b[from]);
  const side = before.turn;
  const capSq = (flag & 2) ? to + (side === 1 ? 8 : -8) : ((flag & 1) ? to : -1);
  const victim = capSq >= 0 ? Math.abs(before.b[capSq]) : 0;

  const base = {
    attacker: mover, victim, side, from, to,
    attackerName: NAME[mover], victimName: NAME[victim] || null,
    check: !!st.check, captured: victim > 0,
  };

  const tag = k => Object.assign({ key: k }, base);

  if (info.ended === 'resign') return tag('resign');
  if (info.ended === 'flag')   return tag('flag');

  if (st.over) {
    if (st.reason === 'checkmate') return tag('checkmate');
    if (st.reason === 'stalemate') return tag('stalemate');
    return tag('draw');
  }

  if (promo) return tag('promotion');
  if (flag & 4) return tag('castle');
  if (flag & 2) return tag('enpassant');

  if (victim) {
    /* Gave up more than was taken, and the piece is now hanging there. */
    const exposed = E.attacked(after, to, -side);
    if (exposed && VAL[mover] > VAL[victim] + 1) return tag('sacrifice');
    if (mover === 5 && victim === 5) return tag('queentrade');

    const hist = info.history || [];
    if (!hist.some(h => h.captured)) return tag('firstblood');
    const last = hist[hist.length - 1];
    if (last && last.captured && last.to === to) return tag('revenge');

    return tag('capture');
  }

  /* A quiet move that walks into a losing square is still a blunder worth showing. */
  if (!victim && VAL[mover] >= 5 && E.attacked(after, to, -side)) return tag('blunder');

  if (st.check) return tag('check');
  return tag('quiet');
}

/** Which moments are worth interrupting the game for, and how hard. */
const WEIGHT = {
  checkmate: 10, flag: 9, resign: 9, stalemate: 8, draw: 7,
  promotion: 8, sacrifice: 7, queentrade: 6, blunder: 6,
  enpassant: 6, castle: 4, firstblood: 6, revenge: 5,
  capture: 4, check: 3, quiet: 0,
};

/** Should this moment play a scene at all, given the player's settings? */
function shouldPlay(moment, fxLevel) {
  const wgt = WEIGHT[moment.key] || 0;
  if (fxLevel === 'off') return false;
  if (fxLevel === 'rare') return wgt >= 7;   // only the big ones
  if (fxLevel === 'quick') return wgt >= 4;  // captures and up
  return wgt >= 3;                           // full
}

w.CBScenes = { MOMENTS, WEIGHT, NAME, VAL, classify, shouldPlay };
})(typeof window !== 'undefined' ? window : globalThis);
