// build.mjs のテスト（ブラウザを使わない静的な検証まで）。見本の作品が通ること・データの間違いで止まること。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readdirSync, copyFileSync, readFileSync, existsSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SKILL } from '../../scripts/lib/engine-files.mjs';

const BUILD = join(SKILL, 'scripts', 'build.mjs');
const EXPAND = join(SKILL, 'scripts', 'expand.mjs');
const build = (work, out) => spawnSync(process.execPath, [BUILD, work, '--out', out], { encoding: 'utf8' });
// 出力は一時のフォルダ（mkdtemp）に書き、終わったらフォルダごと消す（OS の一時フォルダに te-*.html を残さない）
function inTmp(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'te-build-'));
  try { return fn(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
}
const buildWork = work => inTmp(dir => build(work, join(dir, 'out.html')));

// 一時の作品のフォルダ（explainer.json と scenes/01-x.js）を作って build する
function buildScene(src) {
  return inTmp(dir => {
    mkdirSync(join(dir, 'scenes'));
    writeFileSync(join(dir, 'explainer.json'), JSON.stringify({ name: 'テスト', theme: 'tech', total: 9 }));
    writeFileSync(join(dir, 'scenes', '01-x.js'), src);
    return build(dir, join(dir, 'out.html'));
  });
}
const TREE = "{ id: 't', type: 'tree', root: '答え', branches: BR }";
const sceneSrc = (figure, extra) => `const BR = [{ title: 'A' }, { title: 'B' }];\nSCENES.push({ no: 1, title: '見出し', figures: [${figure}], ${extra || ''}
  steps: [{ caption: '一です。' }, { caption: '二です。', motion: [{ do: 'reveal', on: 't' }] }] });\n`;

describe('build.mjs', () => {
  test('見本の作品 examples/figures が通る（エラー 0・注意 0）', () => {
    const r = buildWork(join(SKILL, 'examples', 'figures'));
    assert.equal(r.status, 0, r.stderr);
    assert.ok(!/エラー/.test(r.stderr), r.stderr);
    assert.doesNotMatch(r.stderr, /注意/, '見本に注意が出る（作る人が正しい場面を「直す」ことになる）');
  });

  // テーマで厚み（dark 10px・podcast 0）が変わると型の並べ方も変わる（dark だけ options の案 1 が枠に 1px 入らず、build が止まった）
  ['dark', 'podcast'].forEach(theme => test(`見本の作品 examples/figures はテーマ ${theme} でも通る（エラー 0・注意 0）`, () => {
    const r = inTmp(dir => spawnSync(process.execPath, [BUILD, join(SKILL, 'examples', 'figures'), '--theme', theme, '--out', join(dir, 'out.html')], { encoding: 'utf8' }));
    assert.equal(r.status, 0, r.stderr);
    assert.ok(!/エラー/.test(r.stderr), r.stderr);
    assert.doesNotMatch(r.stderr, /注意/, r.stderr);
  }));

  // 最初のステップの set: 自分で書いたものは注意（最初は全部 idle の約束）。図の reveal・trace が入れたもの（<図>.*）は数えない
  test('最初のステップの set: 図の reveal・trace が入れた分は注意を出さず、自分で書いた set は注意を出す', () => {
    const steps = first => `steps: [${first}, { caption: '二です。' }, { caption: '三です。' }, { caption: '四です。' }, { caption: '五です。' }]`;
    const src = first => `SCENES.push({ no: 1, title: '見出し', figures: [{ id: 't', type: 'tree', root: '答え', branches: [{ title: 'A' }, { title: 'B' }] }],
      nodes: [{ id: 'a', kind: 'box', x: 1500, y: 300, w: 200, h: 120, label: 'A' }], ${steps(first)} });\n`;
    const fig = buildScene(src("{ caption: '一です。', motion: [{ do: 'reveal', on: 't' }] }"));
    assert.equal(fig.status, 0, fig.stderr);
    assert.doesNotMatch(fig.stderr, /最初のステップに set がある/);
    const trace = buildScene(src("{ caption: '一です。', motion: [{ do: 'trace', on: 't' }] }"));
    assert.doesNotMatch(trace.stderr, /最初のステップに set がある/);
    const own = buildScene(src("{ caption: '一です。', set: { a: 'active' }, motion: [{ do: 'reveal', on: 't' }] }"));
    assert.match(own.stderr, /最初のステップに set がある/);
  });

  // 注意は名前（<図>.*）ではなく中身で見分ける: 最初の状態（state）を書いた箱・線は「最初は全部 idle」の外なので数えない。
  // このため expand.mjs で型から抜けた場面（figures が無く、reveal・trace の入れた set が残る）も、元と同じ注意になる
  test('expand で型から抜けた見本の場面は、元と同じ秒数で、最初のステップの set の注意を出さない', () => inTmp(dir => {
    const from = join(SKILL, 'examples', 'figures');
    mkdirSync(join(dir, 'scenes'));
    copyFileSync(join(from, 'explainer.json'), join(dir, 'explainer.json'));
    readdirSync(join(from, 'scenes')).filter(f => f.endsWith('.js')).forEach(f => {
      const src = join(from, 'scenes', f), dest = join(dir, 'scenes', f);
      if (!/figures:/.test(readFileSync(src, 'utf8'))) { copyFileSync(src, dest); return; }
      const x = spawnSync(process.execPath, [EXPAND, src, '--out', dest], { encoding: 'utf8' });
      assert.equal(x.status, 0, x.stderr);
    });
    const a = buildWork(from), b = build(dir, join(dir, 'out.html'));
    assert.equal(b.status, 0, b.stderr);
    assert.doesNotMatch(b.stderr, /最初のステップに set がある/);
    const total = r => (/（\d+ 場面・([\d.]+) 秒/.exec(r.stdout) || [])[1];
    assert.equal(total(b), total(a));
  }));

  test('最初の状態（state）を書いた自分の箱への最初のステップの set は注意しない。state の無い箱は注意する', () => {
    const src = node => `SCENES.push({ no: 1, title: '見出し', nodes: [${node}],
      steps: [{ caption: '一です。', set: { a: 'active' } }, { caption: '二です。' }, { caption: '三です。' }, { caption: '四です。' }, { caption: '五です。' }] });\n`;
    const declared = buildScene(src("{ id: 'a', kind: 'box', x: 300, y: 300, w: 200, h: 120, label: 'A', state: 'plain' }"));
    assert.equal(declared.status, 0, declared.stderr);
    assert.doesNotMatch(declared.stderr, /最初のステップに set がある/);
    const idle = buildScene(src("{ id: 'a', kind: 'box', x: 300, y: 300, w: 200, h: 120, label: 'A' }"));
    assert.match(idle.stderr, /最初のステップに set がある/);
  });

  // 別名を通るパス（シンボリックリンク・macOS の /tmp → /private/tmp）で呼んでも main を動かす
  // （2026-12-09 のレビュー: 「直接呼ばれたか」の見分けがパスの字で比べていて、何も書かずに exit 0 で終わった）
  test('別名のパス（シンボリックリンク）を通して呼んでも、書き出して exit 0', () => inTmp(dir => {
    const link = join(dir, 'skill');
    symlinkSync(SKILL, link);
    const out = join(dir, 'out.html');
    const r = spawnSync(process.execPath, [join(link, 'scripts', 'build.mjs'), join(SKILL, 'examples', 'figures'), '--out', out], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^wrote /m);
    assert.ok(existsSync(out), 'HTML ができていない');
  }));

  test('今の書き方の見本 examples/demo も通る', () => {
    const r = buildWork(join(SKILL, 'examples', 'demo'));
    assert.equal(r.status, 0, r.stderr);
  });

  test('型を使った場面が通る', () => {
    const r = buildScene(sceneSrc(TREE));
    assert.equal(r.status, 0, r.stderr);
  });

  test('型のデータの間違いは、場面のファイル名と図の id を含むエラーで止まる', () => {
    const r = buildScene(sceneSrc(TREE.replace('BR', 'Array.from({ length: 7 }, (_, i) => ({ title: `理由 ${i}` }))')));
    assert.equal(r.status, 1);
    assert.match(r.stderr, /エラー 01-x\.js: 図 t（tree）: branches は 6 個まで/);
  });

  test('新しい項目の間違い（形・矢印・状態・点線）を止める', () => {
    const r = buildScene(`SCENES.push({ no: 1, title: '見出し',
      nodes: [{ id: 'a', kind: 'box', x: 100, y: 300, w: 200, h: 120, label: 'A', shape: 'star', state: 'shiny', thick: 2 },
              { id: 'b', kind: 'card', x: 500, y: 300, w: 200, h: 120, label: 'B', shape: 'circle' }],
      edges: [{ id: 'e', from: 'a', to: 'b', arrow: 'both2', dotted: 'yes', state: 'glow' }],
      steps: [{ caption: '一です。' }] });\n`);
    assert.equal(r.status, 1);
    // 1 行ずつ、どの箱・線のどの項目かまで確かめる（項目の名前だけだと、ほかの行に当たって検査が消えても気づかない）
    [/ノード a: shape は circle・diamond・cylinder/, /ノード a: thick は true か false/, /ノード a: state（最初の状態）は/,
      /線 e: arrow は end・none・both/, /線 e: dotted は true か false/, /線 e: state（最初の状態）は/,
      /ノード b: shape は kind: 'box' に使う/].forEach(re => assert.match(r.stderr, re));
  });

  test('塗りつぶし（solid）の間違いを止める: true か false・box だけ・字を置かない', () => {
    const r = buildScene(`SCENES.push({ no: 1, title: '見出し',
      nodes: [{ id: 'a', kind: 'box', x: 100, y: 300, w: 40, h: 40, shape: 'circle', solid: 'yes' },
              { id: 'b', kind: 'card', x: 500, y: 300, w: 200, h: 120, label: 'B', solid: true },
              { id: 'c', kind: 'box', x: 900, y: 300, w: 200, h: 120, label: 'C', solid: true }],
      steps: [{ caption: '一です。' }] });\n`);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /ノード a: solid は true か false/);
    assert.match(r.stderr, /ノード b: solid は kind: 'box' に使う/);
    assert.match(r.stderr, /ノード c: solid（塗りつぶし）の箱には字・アイコンを置かない/);
    const ok = buildScene(`SCENES.push({ no: 1, title: '見出し',
      nodes: [{ id: 'a', kind: 'box', x: 100, y: 300, w: 40, h: 40, shape: 'circle', solid: true }],
      steps: [{ caption: '一です。' }] });\n`);
    assert.equal(ok.status, 0, ok.stderr);
  });
});
