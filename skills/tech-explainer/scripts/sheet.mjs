// 静止画を 3 列に並べ、各コマの上に「場面-ステップ」の札を付けた一覧を作る
//   node <skill>/scripts/sheet.mjs <出力.png> <png…>
// sharp を探す順: SHARP_FROM（sharp の入った node_modules）→ スキルの node_modules（scripts で npm install sharp）→ Codex に同梱の Node の node_modules
// （ai-slide-gen と同じ置き場所）。どこにも無ければ入れ方を出して止まる
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const CODEX_NODE_MODULES = join(homedir(), '.cache', 'codex-runtimes', 'codex-primary-runtime', 'dependencies', 'node', 'node_modules');
function loadSharp() {
  const bases = [process.env.SHARP_FROM, HERE, CODEX_NODE_MODULES].filter(Boolean);
  const failed = [];
  for (const base of bases) {
    try {
      return createRequire(join(base, 'noop.js'))('sharp');
    } catch (e) {
      // 見つからないときだけ次の場所を探す。入っているのに読めない（Node と sharp の OS・CPU が合わないなど）ときは、その文を出す
      if (e.code !== 'MODULE_NOT_FOUND') throw new Error(`sharp を読み込めない（${base}）: ${e.message.split('\n')[0]}`);
      failed.push(base);
    }
  }
  throw new Error(`sharp が見つからない。${HERE} で npm install sharp するか、SHARP_FROM に sharp の入った node_modules の場所を入れる（探した場所: ${failed.join(' / ')}）`);
}
const sharp = loadSharp();
const [out, ...files] = process.argv.slice(2);
const W = 640, H = 360, LAB = 44, GAP = 16, COLS = 3;
const rows = Math.ceil(files.length / COLS);
const width = COLS * W + (COLS + 1) * GAP, height = rows * (H + LAB) + (rows + 1) * GAP;
const comps = [];
for (const [i, f] of files.entries()) {
  const x = GAP + (i % COLS) * (W + GAP), y = GAP + Math.floor(i / COLS) * (H + LAB + GAP);
  const name = f.split('/').pop().replace('.png', '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); // SVG に入れるので字を逃がす
  const label = Buffer.from(`<svg width="${W}" height="${LAB}"><rect width="100%" height="100%" fill="#0F1E3D"/><text x="14" y="30" font-size="24" font-family="Hiragino Sans" font-weight="700" fill="#FFFFFF">${name}</text></svg>`);
  comps.push({ input: label, left: x, top: y });
  comps.push({ input: await sharp(f).resize(W, H).toBuffer(), left: x, top: y + LAB });
}
await sharp({ create: { width, height, channels: 3, background: '#E2E8F0' } }).composite(comps).png().toFile(out);
console.log(out, files.length);
