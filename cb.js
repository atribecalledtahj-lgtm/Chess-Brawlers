/* Chess Brawlers — shared client core: config, auth, server calls, helpers.
   The publishable key below is meant to be public; row-level security in the
   database is what actually protects player data. */
(function (w) {
'use strict';

const CFG = {
  url: 'https://ferefocbecawfalykyxz.supabase.co',
  key: 'sb_publishable_7Ae54-yMWFTOoBUrI3W77Q_cMOB_MEC',
};

const TCS = [
  { tc: '3+0',  label: '3 min',  sub: 'Blitz',     cat: 'blitz' },
  { tc: '5+0',  label: '5 min',  sub: 'Blitz',     cat: 'blitz' },
  { tc: '10+0', label: '10 min', sub: 'Rapid',     cat: 'rapid' },
  { tc: '30+0', label: '30 min', sub: 'Classical', cat: 'classical' },
];

const RATING_COL = {
  bullet: 'rating_bullet', blitz: 'rating_blitz',
  rapid: 'rating_rapid', classical: 'rating_classical',
};

const catOf = tc => {
  const m = parseInt(tc, 10);
  return m <= 2 ? 'bullet' : m <= 5 ? 'blitz' : m <= 20 ? 'rapid' : 'classical';
};

let sb = null;
function client() {
  if (!sb) {
    if (!w.supabase) throw new Error('offline');
    sb = w.supabase.createClient(CFG.url, CFG.key, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: 'cb-auth' },
      realtime: { params: { eventsPerSecond: 20 } },
    });
  }
  return sb;
}

/* ---------- auth ---------- */
async function session() {
  try { const { data } = await client().auth.getSession(); return data.session || null; }
  catch (e) { return null; }
}
async function me() {
  const s = await session();
  return s ? s.user : null;
}
async function myProfile() {
  const u = await me();
  if (!u) return null;
  const { data } = await client().from('profiles').select('*').eq('id', u.id).single();
  return data || null;
}
const signIn  = (email, password) => client().auth.signInWithPassword({ email, password });
const signUp  = (email, password) => client().auth.signUp({ email, password });
const signOut = () => client().auth.signOut();
const signInGuest = () => client().auth.signInAnonymously();

/** Pick a username; returns {error} if it's taken. */
async function setUsername(name) {
  const u = await me();
  if (!u) return { error: { message: 'not signed in' } };
  const clean = String(name).trim().replace(/[^A-Za-z0-9_]/g, '').slice(0, 16);
  if (clean.length < 3) return { error: { message: 'Use 3–16 letters, numbers or _' } };
  const { error } = await client().from('profiles').update({ username: clean }).eq('id', u.id);
  if (error) return { error: { message: error.code === '23505' ? 'That name is taken' : error.message } };
  return { username: clean };
}

/* ---------- the game server ---------- */
async function play(action, body) {
  const s = await session();
  if (!s) throw new Error('not signed in');
  const res = await fetch(CFG.url + '/functions/v1/play', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: CFG.key,
      Authorization: 'Bearer ' + s.access_token,
    },
    body: JSON.stringify(Object.assign({ action }, body)),
  });
  const out = await res.json().catch(() => ({ error: 'server unreachable' }));
  if (!res.ok) throw Object.assign(new Error(out.error || 'request failed'), { detail: out });
  return out;
}

/* ---------- screenshot reader ---------- */
async function readBoard(dataUrl) {
  const s = await session();
  if (!s) throw Object.assign(new Error('Sign in to read screenshots.'), { code: 'auth' });
  const res = await fetch(CFG.url + '/functions/v1/read-board', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: CFG.key, Authorization: 'Bearer ' + s.access_token },
    body: JSON.stringify({ image: dataUrl, media_type: 'image/jpeg' }),
  });
  const out = await res.json().catch(() => ({ error: 'Board reader unreachable.' }));
  if (!res.ok) throw Object.assign(new Error(out.error || 'Could not read the board.'), { detail: out });
  return out;
}

/* ---------- helpers ---------- */
function fmtClock(ms) {
  if (ms == null) return '--:--';
  const t = Math.max(0, ms);
  const m = Math.floor(t / 60000);
  const s = Math.floor((t % 60000) / 1000);
  if (t < 20000) return m + ':' + String(s).padStart(2, '0') + '.' + Math.floor((t % 1000) / 100);
  return m + ':' + String(s).padStart(2, '0');
}

function ratingOf(profile, cat) {
  if (!profile) return 1200;
  return profile[RATING_COL[cat] || 'rating_blitz'] ?? 1200;
}

function resultLine(game, myId) {
  if (!game || game.status !== 'finished') return '';
  if (game.result === '1/2-1/2') return 'Draw';
  const iWon = (game.result === '1-0' && game.white_id === myId) ||
               (game.result === '0-1' && game.black_id === myId);
  return iWon ? 'You won' : 'You lost';
}

function ratingDelta(game, myId) {
  if (!game || game.white_rating_after == null) return null;
  const before = game.white_id === myId ? game.white_rating_before : game.black_rating_before;
  const after  = game.white_id === myId ? game.white_rating_after  : game.black_rating_after;
  if (before == null || after == null) return null;
  return after - before;
}

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g,
  c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function toast(msg, ms) {
  let el = document.getElementById('cbToast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'cbToast';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), ms || 2600);
}

/** Send the player to sign-in if they are not, returning the user when they are. */
async function requireUser(redirect) {
  const u = await me();
  if (!u) {
    location.href = 'index.html' + (redirect ? '?next=' + encodeURIComponent(redirect) : '');
    return null;
  }
  return u;
}

w.CB = {
  CFG, TCS, RATING_COL, catOf, client, session, me, myProfile,
  signIn, signUp, signOut, signInGuest, setUsername,
  play, readBoard, fmtClock, ratingOf, resultLine, ratingDelta, esc, toast, requireUser,
};
})(window);
