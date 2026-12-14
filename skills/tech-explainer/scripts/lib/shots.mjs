// check.mjs の静止画の後始末（自分が書いた静止画だけを消す）。
// 前は --out の先の「<場面>-*.png」を全部消していたので、--out ~/Desktop で Desktop の 01-x.png も消えた（2026-12-10 のレビュー）。
// 書いた静止画の名前を out の中の一覧（SHOTS_FILE）に残し、次に同じ場面を撮る前に、一覧にある名前だけを消す
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const SHOTS_FILE = '.check-shots.json';
const SHOT = /^[\w.]+-\d{2}\.png$/; // check が書く名前（<場面>-<ステップ 2 桁>.png）。一覧が書き換えられても、フォルダの外やほかのファイルを消さない

// 一覧（無い・壊れているときは空）
function readList(outDir) {
  const file = join(outDir, SHOTS_FILE);
  if (!existsSync(file)) return [];
  try {
    const list = JSON.parse(readFileSync(file, 'utf8'));
    return Array.isArray(list) ? list.filter(n => typeof n === 'string' && SHOT.test(n)) : [];
  } catch { return []; }
}

// 撮り直す場面（keys）の、前に書いた静止画を消す。残した名前（ほかの場面の分）を返す
export function clearOldShots(outDir, keys) {
  const keep = [];
  for (const name of readList(outDir)) {
    if (keys.has(name.split('-')[0])) rmSync(join(outDir, name), { force: true });
    else keep.push(name);
  }
  return keep;
}

// 書いた静止画の名前の一覧を残す
export function saveShots(outDir, names) {
  writeFileSync(join(outDir, SHOTS_FILE), `${JSON.stringify([...new Set(names)].sort(), null, 2)}\n`);
}
