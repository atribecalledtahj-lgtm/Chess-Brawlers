// Turns the model's visual transcription into a FEN placement.
// rows: 8 strings of 8 chars, top row of the picture first, '.' = empty.
// bottom: 'white' | 'black' (whose pieces/side is at the bottom of the picture).
export function rowsToPlacement(rows, bottom) {
  if (!Array.isArray(rows) || rows.length !== 8) throw new Error('need 8 rows');
  let grid = rows.map((r) => {
    const s = String(r).replace(/\s/g, '');
    if (s.length !== 8 || /[^.KQRBNPkqrbnp]/.test(s)) throw new Error('bad row: ' + r);
    return s.split('');
  });
  if (bottom === 'black') grid = grid.reverse().map((r) => r.reverse());
  return grid.map((r) => {
    let out = '', n = 0;
    for (const c of r) { if (c === '.') n++; else { if (n) { out += n; n = 0; } out += c; } }
    return out + (n || '');
  }).join('/');
}

export function sanity(placement) {
  const all = placement.replace(/[\d/]/g, '');
  const count = (c) => all.split(c).length - 1;
  const issues = [];
  if (count('K') !== 1) issues.push('white king count ' + count('K'));
  if (count('k') !== 1) issues.push('black king count ' + count('k'));
  const ranks = placement.split('/');
  if (/[Pp]/.test(ranks[0]) || /[Pp]/.test(ranks[7])) issues.push('pawn on back rank');
  return issues;
}
