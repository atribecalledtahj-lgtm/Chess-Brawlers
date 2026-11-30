import { rowsToPlacement, sanity } from './board.js';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const MODEL = Deno.env.get('BOARD_MODEL') || 'claude-opus-5-5';

const PROMPT = `This is a screenshot that contains a chess board (for example from chess.com, lichess, or a photo of a real board).
Transcribe the board exactly as it is drawn.

Work row by row, top row of the picture first, left to right. For each of the 64 squares write one character:
K Q R B N P for white pieces, k q r b n p for black pieces, . for an empty square.
Look carefully at each piece's shape: knights have a horse head, bishops a pointed mitre with a slit, queens a crown with several points, kings a cross on top, rooks a flat crenellated top, pawns a small round head.
Count the squares: every row must have exactly 8 characters.

Also decide:
- bottom: which colour's side is at the bottom of the picture ("white" or "black"). Use the a-h / 1-8 coordinate labels if visible (if the bottom-left label is a1 or the files read a..h left to right, white is at the bottom; if they read h..a, black is at the bottom). Otherwise judge from the pieces and the player names/avatars.
- to_move: whose turn it is ("w", "b" or "unknown"). Clues: the last move is usually highlighted on two squares; the side whose piece just moved is NOT to move. A running/highlighted clock also shows whose turn it is.

Reply with JSON only, no prose:
{"found": true, "rows": ["........", ... 8 strings ...], "bottom": "white", "to_move": "w", "notes": "anything uncertain"}
If there is no chess board in the image reply {"found": false}.`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  // signed-in players only, so nobody can run up the bill
  const auth = req.headers.get('Authorization') || '';
  const url = Deno.env.get('SUPABASE_URL')!;
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
  const u = await fetch(url + '/auth/v1/user', { headers: { Authorization: auth, apikey: anon } });
  if (!u.ok) return json({ error: 'Sign in to read screenshots.' }, 401);

  const key = Deno.env.get('ANTHROPIC_API_KEY');
  if (!key) return json({ error: 'Screenshot reading is not switched on yet (missing ANTHROPIC_API_KEY).' }, 503);

  let body: { image?: string; media_type?: string };
  try { body = await req.json(); } catch { return json({ error: 'bad request' }, 400); }
  const image = (body.image || '').replace(/^data:[^,]+,/, '');
  if (!image || image.length > 6_000_000) return json({ error: 'Image missing or too large.' }, 400);
  const media_type = ['image/jpeg', 'image/png', 'image/webp'].includes(body.media_type || '') ? body.media_type : 'image/jpeg';

  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 1500,
      messages: [{ role: 'user', content: [
        { type: 'image', source: { type: 'base64', media_type, data: image } },
        { type: 'text', text: PROMPT },
      ] }],
    }),
  });
  if (!r.ok) {
    const t = await r.text();
    console.error('anthropic', r.status, t.slice(0, 500));
    return json({ error: 'The board reader is unavailable right now.' }, 502);
  }
  const out = await r.json();
  const text: string = (out.content || []).filter((c: { type: string }) => c.type === 'text').map((c: { text: string }) => c.text).join('');
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return json({ error: 'Could not read the board.' }, 422);
  let res: { found?: boolean; rows?: string[]; bottom?: string; to_move?: string; notes?: string };
  try { res = JSON.parse(m[0]); } catch { return json({ error: 'Could not read the board.' }, 422); }
  if (!res.found) return json({ error: 'No chess board found in that picture.' }, 422);

  let placement: string;
  try { placement = rowsToPlacement(res.rows, res.bottom === 'black' ? 'black' : 'white'); }
  catch (e) { return json({ error: 'Could not read the board cleanly.', detail: String(e) }, 422); }

  return json({
    placement,
    bottom: res.bottom === 'black' ? 'black' : 'white',
    to_move: res.to_move === 'b' ? 'b' : res.to_move === 'w' ? 'w' : 'unknown',
    issues: sanity(placement),
    notes: res.notes || '',
  });
});
