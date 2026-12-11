import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { moduleDirs } from '../lib/deps.mjs';
import { decodeCtc, ensureOcr, findRegions, mergeLineBoxes, ocrImage } from '../lib/ocr.mjs';
import { normalize } from '../lib/text-match.mjs';

const LIB = resolve(dirname(fileURLToPath(import.meta.url)), '../lib');

test('decodeCtc は続く同じ字と空白（0 番）を除き、確からしさは選んだ字の平均にする', () => {
  const chars = ['', 'あ', 'い'];
  // 時点ごとの確からしさ（空白・あ・い）: あ あ 空白 あ い
  const probs = [0.1, 0.8, 0.1, 0.1, 0.9, 0.0, 0.9, 0.1, 0.0, 0.2, 0.7, 0.1, 0.1, 0.0, 0.9];
  const r = decodeCtc(probs, 5, 3, chars);
  assert.equal(r.text, 'ああい');
  assert.ok(Math.abs(r.conf - (0.8 + 0.7 + 0.9) / 3) < 1e-9);
});

test('findRegions はつながった領域を箱にし、文字らしさの低い領域と小さすぎる領域を捨てる', () => {
  const W = 20;
  const H = 10;
  const prob = new Float32Array(W * H);
  for (let y = 2; y < 6; y++) for (let x = 2; x < 9; x++) prob[y * W + x] = 0.9; // 文字の行
  for (let y = 2; y < 6; y++) for (let x = 12; x < 18; x++) prob[y * W + x] = 0.35; // 文字らしさが低い
  prob[8 * W + 1] = 0.9; // 1 画素だけ
  assert.deepEqual(findRegions(prob, W, H), [{ x0: 2, y0: 2, x1: 9, y1: 6 }]);
});

test('mergeLineBoxes は同じ行の近い箱をつなぎ、離れた箱・別の行の箱はつながない', () => {
  const heading = [{ x0: 0, y0: 0, x1: 100, y1: 20 }, { x0: 110, y0: 1, x1: 200, y1: 21 }];
  assert.deepEqual(mergeLineBoxes(heading), [{ x0: 0, y0: 0, x1: 200, y1: 21 }]);
  const far = [{ x0: 0, y0: 0, x1: 100, y1: 20 }, { x0: 200, y0: 0, x1: 300, y1: 20 }];
  assert.equal(mergeLineBoxes(far).length, 2);
  const twoLines = [{ x0: 0, y0: 0, x1: 100, y1: 20 }, { x0: 0, y0: 30, x1: 100, y1: 50 }];
  assert.equal(mergeLineBoxes(twoLines).length, 2);
});

test('照合の前に、句読点・同じ字の連続・中国語の字体の違いをならす', () => {
  assert.equal(normalize('時間を、'), normalize('時間を'));
  assert.equal(normalize('株式会社〇〇'), normalize('株式会社〇'));
  assert.equal(normalize('不動産会社'), normalize('不動產会社'));
  assert.equal(normalize('資料の説明'), normalize('资料の说明'));
  assert.notEqual(normalize('転記'), normalize('転送'));
});

test('moduleDirs は環境変数、スキル内、実行中の Node の近く、Codex の既定の置き場所の順に探す', () => {
  const dirs = moduleDirs({ env: { RUNTIME_NODE_MODULES: '/rt/node_modules' }, execPath: '/codex/dependencies/node/bin/node', home: '/home/u' });
  assert.equal(dirs[0], '/rt/node_modules');
  assert.ok(dirs[1].endsWith(join('scripts', 'node_modules')));
  assert.equal(dirs[2], join('/codex/dependencies/node/bin', 'node_modules'));
  assert.ok(dirs.includes(join('/codex/dependencies/node', 'node_modules')), 'bin の 1 つ上（Codex の Mac の置き方）');
  assert.equal(dirs.at(-1), join('/home/u', '.cache', 'codex-runtimes', 'codex-primary-runtime', 'dependencies', 'node', 'node_modules'));
});

test('同梱の文字認識で、試しの画像の日本語と数字を読める', async () => {
  const ocr = await ensureOcr();
  const items = await ocrImage(ocr, join(LIB, 'ocr-self-test.png'));
  const read = items.map((o) => o.text).join('').replace(/\s/g, '');
  assert.ok(read.includes('日本語') && read.includes('123'), read);
  assert.ok(items.every((o) => o.x >= 0 && o.x <= 1 && o.y >= 0 && o.y <= 1 && o.conf > 0));
});
