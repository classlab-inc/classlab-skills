// engine/ のどのファイルを、どの順で 1 枚の HTML に入れるか（build・expand・テストが同じものを使う）。
// 図の型は engine/figures/<型>.js を置くだけで入る（ファイル名の順。登録の 1 行は要らない）。ファイル名は型の名前の形（英小文字・数字・-）だけを読み、
// Finder の複製（「tree copy.js」）・macOS の「._tree.js」などは読まない（紛れても、図を使わない作品まで build が止まらないように）
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

export const SKILL = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
// アイコン → 共通 → 動き → 箱 → 図形 → 線 → 状態の積み上げ → 章の扉 → 図の大きさ → 図の型の仕組み → 図の型 → 再生の操作 → 本体 → 検査
const HEAD = ['icons.js', 'lib.js', 'motion.js', 'nodes.js', 'shapes.js', 'edges.js', 'states.js', 'door.js', 'figsize.js', 'figures.js'];
const TAIL = ['player.js', 'engine.js', 'inspect.js'];
const TYPE_FILE = /^[a-z][a-z0-9-]*\.js$/; // 型の名前（figures.js の register と同じ形）＋ .js

export function engineFiles(skill = SKILL) {
  const dir = join(skill, 'engine', 'figures');
  const types = existsSync(dir) ? readdirSync(dir).filter(f => TYPE_FILE.test(f)).sort().map(f => `figures/${f}`) : [];
  return [...HEAD, ...types, ...TAIL];
}

export function readEngine(skill = SKILL) {
  return engineFiles(skill).map(f => `// ===== engine/${f} =====\n${readFileSync(join(skill, 'engine', f), 'utf8')}`).join('\n');
}

// vm でエンジンを読む（DOM は使わない）。返す ctx の ENGINE_META が build の検証に使う定数と関数、EP が部品。
// ファイルごとに読むので、構文の誤りや読むときのエラーは「engine/<ファイル>:<行>: …」の文になる（1 つにつないだ行番号にしない）。
// 図の型のファイルは、ファイル名と同じ名前の型を 1 つだけ登録しているかも確かめる
export function loadEngine(EXPLAINER, skill = SKILL) {
  const ctx = vm.createContext({ EXPLAINER });
  engineFiles(skill).forEach(f => {
    const filename = `engine/${f}`, before = f.startsWith('figures/') ? typesOf(ctx) : null;
    try {
      new vm.Script(readFileSync(join(skill, 'engine', f), 'utf8'), { filename }).runInContext(ctx);
    } catch (e) {
      const line = new RegExp(`${filename.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}:(\\d+)`).exec(String(e && e.stack));
      throw new Error(`${filename}${line ? `:${line[1]}` : ''}: ${e && e.message}`);
    }
    if (before) checkRegistered(ctx, f, before);
  });
  return ctx;
}
const typesOf = ctx => (ctx.EP && ctx.EP.figures ? Array.from(ctx.EP.figures.types()) : []);
function checkRegistered(ctx, f, before) {
  const want = f.replace(/^figures\//, '').replace(/\.js$/, ''), added = typesOf(ctx).filter(t => !before.includes(t));
  if (added.length !== 1 || added[0] !== want) {
    throw new Error(`engine/${f}: ファイル名と同じ名前の型「${want}」を 1 つ登録する（登録したのは ${added.length ? added.map(t => `「${t}」`).join('・') : 'なし'}）`);
  }
}
