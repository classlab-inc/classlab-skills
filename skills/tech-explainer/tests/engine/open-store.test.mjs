// 左右が開いた長方形（shape: 'open'。DFD の保管所）のテスト。元の slidegen は保管所を「左右が開いた横長の長方形（上下 2 本の横線だけ）・
// 左端に短い縦の仕切り線・仕切りの左に id・右に名前」と決め、「円柱にしない」と書いている（visual-common.mjs の openRect・visual-flow.mjs の dfd）。
// head（仕切りの左の字）は shape: 'open' の箱にだけ書ける。見た目は check（DOM）と静止画で確かめる。ここは DOM を使わない計算と build の値の検査。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { engine, plain } from '../helpers/engine.mjs';
import { SKILL } from '../../scripts/lib/engine-files.mjs';

const { META, EP } = engine();
const ND = EP.nodes, LIB = EP.lib;
const box = extra => ({ id: 'n', kind: 'box', x: 100, y: 300, w: 400, h: 100, shape: 'open', head: 'D1', label: '索引', size: 28, ...extra });
// パスを M で区切った線の一覧（[x0, y0, x1, y1]）。H は横、V は縦
function segments(d) {
  return d.split('M').filter(Boolean).map(part => {
    const m = part.match(/^([\d.]+) ([\d.]+)([HV])([\d.]+)$/);
    assert.ok(m, `直線でない線: M${part}`);
    const x = +m[1], y = +m[2], v = +m[4];
    return m[3] === 'H' ? [x, y, v, y] : [x, y, x, v];
  });
}

describe('左右が開いた長方形（shape: open）', () => {
  test('形の一覧と、書ける項目（head）にある', () => {
    assert.ok(META.SHAPES.includes('open'));
    assert.ok(META.KEYS.node.includes('head'));
  });

  test('仕切りの左の幅は、等幅の見積もり×字の大きさ＋左右の余白', () => {
    assert.equal(LIB.openHeadW(box({})), Math.ceil(LIB.monoUnits('D1') * 28 + LIB.OPEN_HEAD.pad * 2));
    assert.equal(LIB.openHeadW(box({ head: undefined })), 0);
  });

  test('線は上下 2 本の横線と、仕切りの縦線だけ（左右の縦線は描かない）', () => {
    const s = ND.shapeOf(box({})), hw = LIB.openHeadW(box({}));
    const segs = segments(s.open);
    assert.equal(segs.length, 3);
    assert.deepEqual(segs[0], [2.5, 2.5, 397.5, 2.5]);    // 上の線
    assert.deepEqual(segs[1], [2.5, 97.5, 397.5, 97.5]);  // 下の線
    assert.deepEqual(segs[2], [hw, 2.5, hw, 97.5]);       // 仕切り
    // 面（塗り）は四角のまま。縁は描かない（applySkin が main の線を消す）
    assert.match(s.d, /^M2\.5 2\.5H397\.5V97\.5H2\.5Z$/);
  });

  test('head を書かない箱は仕切りを描かない（上下 2 本だけ）', () => {
    assert.equal(segments(ND.shapeOf(box({ head: undefined })).open).length, 2);
  });

  test('厚みを付けない（左右が開いた形に厚みの面を付けると、右の厚みが閉じた辺に見える）', () => {
    assert.equal(ND.hasDepth(box({})), false);
    assert.equal(ND.hasDepth(box({ shape: 'cylinder', head: undefined })), true);
  });

  // 元の絵は線だけで面を塗らない。白で塗ると、スイムレーンの灰の帯の上で白い四角の縁が閉じた辺に見える。active は強調の色で塗る
  test('面の不透明度: 白（plain・idle・done）は塗らず、強調の色（active）は塗る。書いた塗り（fill）はそのまま', () => {
    assert.equal(ND.openFillAlpha(box({}), LIB.rgbOf('white')), 0);
    assert.equal(ND.openFillAlpha(box({}), LIB.rgbOf('accent')), 1);
    assert.equal(ND.openFillAlpha(box({ fill: 'accentTint' }), LIB.tintColor('accentTint')), 1);
  });

  test('線の端は四角の辺のまま。字を置ける内側の四角は仕切りの右', () => {
    ['l', 'r', 't', 'b'].forEach(side => assert.equal(LIB.shapeInset(box({}), side, 350), 0));
    const hw = LIB.openHeadW(box({}));
    assert.deepEqual(plain(LIB.innerRect(box({}))), { x: 100 + hw, y: 300, w: 400 - hw, h: 100 });
  });

  test('箱の見積もりは、仕切りの左の幅だけ広い', () => {
    const n = box({ w: 0 });
    const flat = META.contentNeed({ ...n, shape: undefined, head: undefined }, [{ text: n.label, size: 28 }], true, META.MARGIN, META.textUnits);
    const open = META.contentNeed(n, [{ text: n.label, size: 28 }], true, META.MARGIN, META.textUnits);
    assert.equal(open.w, flat.w + LIB.openHeadW(n));
    assert.equal(open.h, flat.h);
  });
});

// ---------------------------------------------------------------- build の値の検査（一時の作品で build する）
function buildNodes(nodesSrc) {
  const dir = mkdtempSync(join(tmpdir(), 'te-open-'));
  try {
    mkdirSync(join(dir, 'scenes'));
    writeFileSync(join(dir, 'explainer.json'), JSON.stringify({ name: 'テスト', theme: 'tech', total: 9 }));
    writeFileSync(join(dir, 'scenes', '01-x.js'), `SCENES.push({ no: 1, title: '見出し', nodes: [${nodesSrc}], steps: [{ caption: '字幕です。' }] });\n`);
    return spawnSync(process.execPath, [join(SKILL, 'scripts', 'build.mjs'), dir, '--out', join(dir, 'out.html')], { encoding: 'utf8' });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
const AT = "kind: 'box', x: 200, y: 400, w: 400, h: 90";
describe('build: 左右が開いた長方形の値', () => {
  test('shape: open と head は、エラーにも注意にもならない', () => {
    const r = buildNodes(`{ id: 's', ${AT}, shape: 'open', head: 'D1', label: '索引', size: 28 }`);
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.doesNotMatch(r.stderr + r.stdout, /ノード s/); // 箱の注意（箱が小さいかもしれない など）が出ない。場面の長さの注意は別
  });
  test('head は shape: open の箱だけ・文字だけ', () => {
    const a = buildNodes(`{ id: 's', ${AT}, head: 'D1', label: '索引' }`);
    assert.notEqual(a.status, 0);
    assert.match(a.stderr + a.stdout, /head は shape: 'open'/);
    const b = buildNodes(`{ id: 's', ${AT}, shape: 'open', head: 1, label: '索引' }`);
    assert.notEqual(b.status, 0);
    assert.match(b.stderr + b.stdout, /head は空でない文字/);
  });
});
