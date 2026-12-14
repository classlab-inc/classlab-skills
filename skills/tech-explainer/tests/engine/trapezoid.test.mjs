// 台形の形（shape: 'trapezoid' 上が狭い・'trapezoid-down' 下が狭い）のテスト。ファネル（funnel）とピラミッド（pyramid）の段に使う。
// 元の tech（slidegen）のファネル・ピラミッドは台形を積んだ絵なので、四角の箱では「ファネルに見えない」。
// 斜めの辺の横のずれは片側 高さ×0.5（lib.trapSlant）。同じ高さの段を積むと、斜めの辺が 1 本の線にそろう。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine, plain } from '../helpers/engine.mjs';

const { META, EP } = engine();
const ND = EP.nodes, LIB = EP.lib;
const box = extra => ({ id: 'n', kind: 'box', x: 100, y: 300, w: 400, h: 100, ...extra });

describe('台形の形', () => {
  test('形の一覧に入っている（build が知らない形として止めない）', () => {
    assert.ok(META.SHAPES.includes('trapezoid'));
    assert.ok(META.SHAPES.includes('trapezoid-down'));
  });

  test('斜めの辺の横のずれは片側 高さ×0.5', () => assert.equal(LIB.trapSlant(100), 50));

  // 角は 8px 丸める（Q の制御点が角の点）。とがった角のままだと、影（drop-shadow）がコマごとに 1〜2/255 揺れて same-frame が通らない
  const corners = d => [...d.matchAll(/Q([\d.]+) ([\d.]+) /g)].map(m => [+m[1], +m[2]]);
  test('上が狭い台形の線: 上の辺は内側、下の辺は箱いっぱい（角は丸める）', () => {
    const d = ND.shapeOf(box({ shape: 'trapezoid' })).d;
    assert.deepEqual(corners(d), [[50, 2.5], [350, 2.5], [397.5, 97.5], [2.5, 97.5]]);
    assert.match(d, /Z$/);
  });

  test('下が狭い台形の線: 上の辺は箱いっぱい、下の辺は内側（角は丸める）', () => {
    const d = ND.shapeOf(box({ shape: 'trapezoid-down' })).d;
    assert.deepEqual(corners(d), [[2.5, 2.5], [397.5, 2.5], [350, 97.5], [50, 97.5]]);
  });

  test('字を置ける内側の四角は、狭い辺の幅', () => {
    assert.deepEqual(plain(LIB.innerRect(box({ shape: 'trapezoid' }))), { x: 150, y: 300, w: 300, h: 100 });
    assert.deepEqual(plain(LIB.innerRect(box({ shape: 'trapezoid-down' }))), { x: 150, y: 300, w: 300, h: 100 });
  });

  test('縁の深さ: 左右の辺は狭い側ほど深い（線が斜めの辺につながる）', () => {
    const up = box({ shape: 'trapezoid' }), down = box({ shape: 'trapezoid-down' });
    assert.equal(LIB.shapeInset(up, 'r', 350), 25);    // 真ん中の高さで片側のずれの半分
    assert.equal(LIB.shapeInset(up, 'r', 300), 50);    // 上の端
    assert.equal(LIB.shapeInset(up, 'l', 400), 0);     // 下の端
    assert.equal(LIB.shapeInset(down, 'r', 300), 0);
    assert.equal(LIB.shapeInset(down, 'r', 400), 50);
    assert.equal(LIB.shapeInset(up, 'b', 120), 0);     // 広い辺はどこも 0
    assert.equal(LIB.shapeInset(up, 't', 300), 0);     // 狭い辺の内側は 0
    assert.equal(LIB.shapeInset(up, 't', 125), 50);    // 狭い辺の外は斜めの辺まで
  });

  test('中にあるか: 斜めの辺の外は外', () => {
    const up = box({ shape: 'trapezoid' });
    assert.equal(LIB.insideShape(up, 300, 350), true);
    assert.equal(LIB.insideShape(up, 110, 305), false); // 左上の角（斜めの外）
    assert.equal(LIB.insideShape(up, 110, 395), true);  // 左下の角（広い辺の側）
    const down = box({ shape: 'trapezoid-down' });
    assert.equal(LIB.insideShape(down, 110, 305), true);
    assert.equal(LIB.insideShape(down, 110, 395), false);
  });

  test('箱の見積もりは、両側の斜めの分だけ広い', () => {
    const n = box({ shape: 'trapezoid', label: '単体テスト', size: 30, w: 0 });
    const flat = META.contentNeed({ ...n, shape: undefined }, [{ text: n.label, size: 30 }], false, META.MARGIN, META.textUnits);
    const trap = META.contentNeed(n, [{ text: n.label, size: 30 }], false, META.MARGIN, META.textUnits);
    assert.equal(trap.w, flat.w + 100);
    assert.equal(trap.h, flat.h);
  });
});

// ファネル・ピラミッドの 4・5 段で、accent と ink のあいだに入れる濃い水色（元の絵の 3 段目の青）。灰（muted）は idle・dim と見分けにくい
describe('濃い水色の塗り（accentDeep）', () => {
  const rgb = name => plain(LIB.rgbOf(LIB.tintColor(name)));
  test('塗りの一覧にあり、accent を ink へ半分寄せた色', () => {
    assert.ok(ND.FILLS.includes('accentDeep'));
    assert.ok(META.FILLS.includes('accentDeep'));
    assert.deepEqual(rgb('accentDeep'), plain(LIB.mixColor('accent', 'ink', 0.5)));
  });
  test('塗りの上の字は白（濃い面の上で読める）', () => {
    const p = ND.paintOf(box({ fill: 'accentDeep', label: 'x' }), ND.LOOK.plain);
    assert.deepEqual(plain(p.fg), plain(LIB.rgbOf('white')));
  });
});
