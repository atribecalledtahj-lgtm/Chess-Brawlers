// Chess Brawlers — authoritative game server.
// Every change to a game goes through here: the browser never writes to the
// games table. Moves are re-validated against the rules, and the clock is
// measured from the server's own timestamps, so a tampered client cannot
// make an illegal move or invent time it did not have.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import R from "./rules.js";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });

type Pos = any;

/** Replay a game's move list into a position, collecting repetition keys. */
function replay(moves: string) {
  let pos: Pos = R.makePos();
  const keys: string[] = [R.posKey(pos)];
  const list = moves ? moves.split(" ").filter(Boolean) : [];
  for (const u of list) {
    const m = R.findMove(pos, u);
    if (!m) throw new Error("corrupt game record at " + u);
    pos = R.apply(pos, m);
    keys.push(R.posKey(pos));
  }
  return { pos, keys, list };
}

const kFactor = (games: number, rating: number) =>
  games < 30 ? 40 : rating >= 2400 ? 10 : 20;

function newRating(ra: number, rb: number, score: number, k: number) {
  const expected = 1 / (1 + Math.pow(10, (rb - ra) / 400));
  return Math.round(ra + k * (score - expected));
}

const COL = {
  bullet: "rating_bullet",
  blitz: "rating_blitz",
  rapid: "rating_rapid",
  classical: "rating_classical",
} as const;

/** Settle a finished game: write the result and move both players' ratings. */
async function finish(
  db: any, game: any, result: string, reason: string,
  clocks: { white_ms: number; black_ms: number },
) {
  const patch: Record<string, unknown> = {
    status: "finished",
    result,
    reason,
    ended_at: new Date().toISOString(),
    draw_offer: null,
    white_ms: clocks.white_ms,
    black_ms: clocks.black_ms,
  };

  if (game.rated) {
    const col = COL[game.category as keyof typeof COL] ?? "rating_blitz";
    const { data: ps } = await db.from("profiles")
      .select("id, games, wins, losses, draws, " + col)
      .in("id", [game.white_id, game.black_id]);
    const w = ps?.find((p: any) => p.id === game.white_id);
    const b = ps?.find((p: any) => p.id === game.black_id);
    if (w && b) {
      const wr = w[col] as number, br = b[col] as number;
      const wScore = result === "1-0" ? 1 : result === "0-1" ? 0 : 0.5;
      const wNew = newRating(wr, br, wScore, kFactor(w.games, wr));
      const bNew = newRating(br, wr, 1 - wScore, kFactor(b.games, br));
      patch.white_rating_before = wr;
      patch.black_rating_before = br;
      patch.white_rating_after = wNew;
      patch.black_rating_after = bNew;
      await db.from("profiles").update({
        [col]: wNew,
        games: w.games + 1,
        wins: w.wins + (wScore === 1 ? 1 : 0),
        losses: w.losses + (wScore === 0 ? 1 : 0),
        draws: w.draws + (wScore === 0.5 ? 1 : 0),
      }).eq("id", w.id);
      await db.from("profiles").update({
        [col]: bNew,
        games: b.games + 1,
        wins: b.wins + (wScore === 0 ? 1 : 0),
        losses: b.losses + (wScore === 1 ? 1 : 0),
        draws: b.draws + (wScore === 0.5 ? 1 : 0),
      }).eq("id", b.id);
    }
  }

  const { data } = await db.from("games").update(patch).eq("id", game.id).select().single();
  return data;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const auth = req.headers.get("Authorization") ?? "";
  const asUser = createClient(URL_, ANON, { global: { headers: { Authorization: auth } } });
  const { data: { user } } = await asUser.auth.getUser();
  if (!user) return json({ error: "not signed in" }, 401);

  const db = createClient(URL_, SERVICE);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "bad request" }, 400); }
  const action = String(body.action ?? "");
  const gameId = String(body.game_id ?? "");
  if (!gameId) return json({ error: "game_id required" }, 400);

  const { data: game } = await db.from("games").select("*").eq("id", gameId).single();
  if (!game) return json({ error: "no such game" }, 404);

  const isWhite = game.white_id === user.id;
  const isBlack = game.black_id === user.id;
  if (!isWhite && !isBlack) return json({ error: "not your game" }, 403);
  if (game.status !== "active") return json({ game });

  const me: "w" | "b" = isWhite ? "w" : "b";
  const them: "w" | "b" = isWhite ? "b" : "w";
  const now = Date.now();
  const elapsed = Math.max(0, now - new Date(game.last_move_at).getTime());

  // Clock as it stands right now: only the side to move is burning time.
  const liveWhite = game.turn === "w" ? game.white_ms - elapsed : game.white_ms;
  const liveBlack = game.turn === "b" ? game.black_ms - elapsed : game.black_ms;

  // --- a flag is checked before anything else, whoever asked ---
  if (liveWhite <= 0 || liveBlack <= 0) {
    const flagged = liveWhite <= 0 ? "w" : "b";
    const { pos } = replay(game.moves);
    const winnerColor = flagged === "w" ? -1 : 1;
    const clocks = { white_ms: Math.max(0, liveWhite), black_ms: Math.max(0, liveBlack) };
    if (!R.canMate(pos.b, winnerColor)) {
      const g = await finish(db, game, "1/2-1/2", "timeout vs insufficient material", clocks);
      return json({ game: g });
    }
    const g = await finish(db, game, flagged === "w" ? "0-1" : "1-0", "time out", clocks);
    return json({ game: g });
  }

  if (action === "claim_time") return json({ game });

  if (action === "resign") {
    const g = await finish(db, game, me === "w" ? "0-1" : "1-0", "resignation",
      { white_ms: liveWhite, black_ms: liveBlack });
    return json({ game: g });
  }

  if (action === "abort") {
    if (game.ply >= 2) return json({ error: "too late to abort" }, 400);
    const { data: g } = await db.from("games").update({
      status: "aborted", reason: "aborted", ended_at: new Date().toISOString(),
    }).eq("id", game.id).select().single();
    return json({ game: g });
  }

  if (action === "draw_offer") {
    const { data: g } = await db.from("games").update({ draw_offer: me })
      .eq("id", game.id).eq("status", "active").select().single();
    return json({ game: g });
  }

  if (action === "draw_decline") {
    const { data: g } = await db.from("games").update({ draw_offer: null })
      .eq("id", game.id).select().single();
    return json({ game: g });
  }

  if (action === "draw_accept") {
    if (game.draw_offer !== them) return json({ error: "no offer to accept" }, 400);
    const g = await finish(db, game, "1/2-1/2", "agreement",
      { white_ms: liveWhite, black_ms: liveBlack });
    return json({ game: g });
  }

  if (action !== "move") return json({ error: "unknown action" }, 400);

  // ---------------- a move ----------------
  if (game.turn !== me) return json({ error: "not your turn" }, 409);

  const { pos, keys } = replay(game.moves);
  const mv = R.findMove(pos, body.uci);
  if (!mv) return json({ error: "illegal move" }, 400);

  const san = R.toSAN(pos, mv);
  const after = R.apply(pos, mv);
  keys.push(R.posKey(after));

  // the mover pays for the think, then banks the increment
  const spent = elapsed;
  let whiteMs = game.white_ms, blackMs = game.black_ms;
  if (me === "w") whiteMs = whiteMs - spent + game.inc_ms;
  else blackMs = blackMs - spent + game.inc_ms;
  if (whiteMs < 0) whiteMs = 0;
  if (blackMs < 0) blackMs = 0;

  const moves = (game.moves ? game.moves + " " : "") + R.moveUCI(mv);
  const st = R.status(after, keys);

  const base = {
    moves,
    ply: game.ply + 1,
    turn: me === "w" ? "b" : "w",
    white_ms: whiteMs,
    black_ms: blackMs,
    last_move_at: new Date(now).toISOString(),
    draw_offer: null,
  };

  if (st.over) {
    const { data: mid } = await db.from("games").update(base).eq("id", game.id).select().single();
    let result = "1/2-1/2";
    if (st.reason === "checkmate") result = me === "w" ? "1-0" : "0-1";
    const g = await finish(db, mid, result, st.reason,
      { white_ms: whiteMs, black_ms: blackMs });
    return json({ game: g, san });
  }

  const { data: g } = await db.from("games").update(base)
    .eq("id", game.id).eq("status", "active").eq("turn", me)
    .select().single();
  if (!g) return json({ error: "move rejected" }, 409);
  return json({ game: g, san, check: st.check });
});
