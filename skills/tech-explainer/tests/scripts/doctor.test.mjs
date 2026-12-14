// doctor（scripts/doctor.mjs）の判定の部品（scripts/lib/doctor-lib.mjs）。ブラウザは使わない（画素の読み込みは ffmpeg があるときだけ）。
// doctor は、作った人と同じ絵・同じ声になるかを確かめる: Node・Chrome・ffmpeg・字体・声の設定と鍵、見本（examples/figures）の静止画と基準の画素
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  checkNode, comparePixels, pixelVerdict, fontVerdict, chromeNote, domResult, voiceVerdict, decodeRgb, summarize,
  MIN_NODE_MAJOR, MAX_DIFF_RATIO,
} from '../../scripts/lib/doctor-lib.mjs';
import { locateTool } from '../../scripts/lib/voice-tools.mjs';
import { SKILL } from '../../scripts/lib/engine-files.mjs';

const img = (w, h, fill = 255) => ({ width: w, height: h, data: new Uint8Array(w * h * 3).fill(fill) });
const paint = (im, x, y, v) => { const i = (y * im.width + x) * 3; im.data[i] = v; im.data[i + 1] = v; im.data[i + 2] = v; };

describe('checkNode', () => {
  test(`Node ${MIN_NODE_MAJOR} 以上なら ok（テストの入口が Node 22 の node --test <フォルダ> を使う）`, () => {
    assert.equal(checkNode('v22.1.0').ok, true);
    assert.equal(checkNode('v24.0.0').ok, true);
    const old = checkNode('v20.11.1');
    assert.equal(old.ok, false);
    assert.match(old.text, /22 以上/);
  });
});

describe('comparePixels', () => {
  test('同じ絵は差 0・範囲なし', () => {
    const d = comparePixels(img(4, 3), img(4, 3));
    assert.deepEqual(d, { total: 12, differing: 0, max: 0, ratio: 0, box: null });
  });

  test('差が許す幅（tol）以下の画素は数えない。超えた画素を数え、範囲（左上・右下）を返す', () => {
    const a = img(10, 10), b = img(10, 10);
    paint(b, 1, 2, 250);          // 差 5（数えない）
    paint(b, 3, 4, 100);          // 差 155
    paint(b, 7, 8, 0);            // 差 255
    const d = comparePixels(a, b, { tol: 8 });
    assert.equal(d.differing, 2);
    assert.equal(d.max, 255);
    assert.equal(d.ratio, 2 / 100);
    assert.deepEqual(d.box, { x: 3, y: 4, w: 5, h: 5 });
  });

  test('大きさが違えば、画素は比べずに sizeMismatch', () => {
    const d = comparePixels(img(4, 3), img(3, 4));
    assert.equal(d.sizeMismatch, true);
  });
});

describe('pixelVerdict', () => {
  test('差 0 は「画素まで同じ」', () => {
    assert.equal(pixelVerdict({ total: 100, differing: 0, max: 0, ratio: 0, box: null }).level, 'same');
  });
  test(`差のある画素が ${MAX_DIFF_RATIO * 100}% 以下なら「ほぼ同じ」（Chrome や macOS の版で字の縁が変わる程度）`, () => {
    const v = pixelVerdict({ total: 1000, differing: 1, max: 40, ratio: 0.001, box: { x: 1, y: 2, w: 3, h: 4 } });
    assert.equal(v.level, 'close');
  });
  test('それより多ければ「違う」。割合と場所を文に出す', () => {
    const v = pixelVerdict({ total: 1000, differing: 300, max: 255, ratio: 0.3, box: { x: 10, y: 20, w: 300, h: 40 } });
    assert.equal(v.level, 'different');
    assert.match(v.text, /30\.00%/);
    assert.match(v.text, /x 10・y 20 から 幅 300・高さ 40/);
  });
  test('大きさが違えば「違う」', () => {
    assert.equal(pixelVerdict({ sizeMismatch: true, a: '1920×1080', b: '1280×720' }).level, 'different');
  });
});

describe('fontVerdict', () => {
  test('基準と同じ字体の組なら ok', () => {
    assert.equal(fontVerdict(['Hiragino Sans', 'Menlo'], ['Menlo', 'Hiragino Sans']).ok, true);
  });
  test('基準の字体が使われていなければ NG。無いもの・代わりに使われたものを出す', () => {
    const v = fontVerdict(['Hiragino Sans', 'Menlo'], ['Noto Sans JP', 'Menlo']);
    assert.equal(v.ok, false);
    assert.match(v.text, /Hiragino Sans/);
    assert.match(v.text, /Noto Sans JP/);
  });
});

describe('chromeNote', () => {
  test('基準と同じ主の版なら空。違えば版を並べた注意', () => {
    assert.equal(chromeNote('Chrome/159.0.8154.59', 'Chrome/159.0.8154.70'), '');
    assert.match(chromeNote('Chrome/159.0.8154.59', 'HeadlessChrome/161.0.1.2'), /159.*161/);
  });
});

describe('domResult（check.mjs の出力と終了コード）', () => {
  test('終了コード 0 で「DOM の問題: なし」なら ok', () => {
    assert.equal(domResult(0, 'x\nDOM の問題: なし（ノードの重なり…）\n').ok, true);
  });
  test('問題の件数の行があれば、その行を出して NG', () => {
    const r = domResult(1, '\nDOM の問題 3 件（うち 余白が足りない 2 件・動きの途中の重なり 0 件・そのほか 1 件）:\n');
    assert.equal(r.ok, false);
    assert.match(r.text, /DOM の問題 3 件/);
  });
});

describe('voiceVerdict（値は出さない）', () => {
  test('同梱の声で、ElevenLabs が professional と答えれば ok', () => {
    const v = voiceVerdict('harune', { source: 'bundled', isSameAsBundled: true, status: 200, category: 'professional' });
    assert.equal(v.level, 'ok');
    assert.match(v.text, /同梱の声・category professional/);
  });
  test('手元の設定が同梱と違う声なら注意（ほかの人とは違う声になる）', () => {
    const v = voiceVerdict('harune', { source: 'user', isSameAsBundled: false, status: 200, category: 'cloned' });
    assert.equal(v.level, 'note');
    assert.match(v.text, /同梱と違う/);
  });
  test('鍵が無効（401・invalid_api_key）は NG', () => {
    assert.equal(voiceVerdict('harune', { source: 'bundled', isSameAsBundled: true, status: 401, detail: 'invalid_api_key' }).level, 'ng');
  });
  test('声を読む権限が無い鍵（401 のほか）・自分のライブラリに無い声（404）は注意（合成はできることがあるので、ほかの人を誤って止めない）', () => {
    const perm = voiceVerdict('harune', { source: 'bundled', isSameAsBundled: true, status: 401, detail: 'missing_permissions' });
    assert.equal(perm.level, 'note');
    assert.match(perm.text, /権限/);
    const missing = voiceVerdict('harune', { source: 'bundled', isSameAsBundled: true, status: 404 });
    assert.equal(missing.level, 'note');
    assert.match(missing.text, /Voice Library/);
  });
  test('ElevenLabs が 500 などを返した・送れないときは NG', () => {
    assert.equal(voiceVerdict('harune', { source: 'bundled', isSameAsBundled: true, status: 500 }).level, 'ng');
    assert.equal(voiceVerdict('harune', { source: 'bundled', isSameAsBundled: true, status: '送れない（TimeoutError）' }).level, 'ng');
  });
  test('鍵が無い・確かめない（--offline）は注意だけ（声なしの動画は作れる）', () => {
    assert.equal(voiceVerdict('harune', { source: 'bundled', isSameAsBundled: true, status: null }).level, 'note');
  });
});

describe('summarize', () => {
  test('NG が 1 つでもあれば終了コード 1', () => {
    assert.equal(summarize([{ level: 'ok' }, { level: 'note' }]).code, 0);
    assert.equal(summarize([{ level: 'ok' }, { level: 'ng' }]).code, 1);
    assert.match(summarize([{ level: 'ng' }, { level: 'ng' }]).text, /2 件/);
  });
});

const FFMPEG = locateTool('ffmpeg'), FFPROBE = locateTool('ffprobe');
describe('decodeRgb（ffmpeg で PNG を画素に）', { skip: !(FFMPEG && FFPROBE) && 'ffmpeg・ffprobe が無い' }, () => {
  test('PNG を幅・高さ・RGB の並びにする', () => {
    const dir = mkdtempSync(join(tmpdir(), 'te-doctor-'));
    try {
      // 決まった画素（4×2）を PNG に書き、読み戻して同じ並びになるか
      const pixels = Buffer.from(Array.from({ length: 4 * 2 * 3 }, (_, i) => (i * 37) % 256));
      const raw = join(dir, 'px.rgb'), png = join(dir, 'px.png');
      writeFileSync(raw, pixels);
      execFileSync(FFMPEG, ['-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', '4x2', '-i', raw, '-frames:v', '1', png]);
      const d = decodeRgb(png, { ffmpeg: FFMPEG, ffprobe: FFPROBE });
      assert.equal(d.width, 4);
      assert.equal(d.height, 2);
      assert.deepEqual([...d.data], [...pixels]);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});

describe('同梱の基準（examples/baseline）', () => {
  test('meta.json に撮った Chrome・字体・静止画の名前があり、静止画がそろっている', () => {
    const meta = JSON.parse(readFileSync(join(SKILL, 'examples', 'baseline', 'meta.json'), 'utf8'));
    assert.match(meta.chrome, /Chrome\/\d+/);
    assert.ok(meta.fonts.includes('Hiragino Sans'));
    assert.ok(meta.shots.length >= 3 && meta.shots.length <= 6, '数枚（容量を抑える）');
    for (const s of meta.shots) assert.ok(readFileSync(join(SKILL, 'examples', 'baseline', s)).length > 1000, s);
  });
});
