// 新しい部品のテスト: 形（丸・ひし形・円柱）・線（ずっと点線・両向きの矢印）・太い輪郭・普通の見た目（plain）・アイコン 8 個。
// 見た目は check（DOM）と静止画で確かめる。ここは、DOM を使わない計算（線の端・中の四角・箱の見積もり・項目名）だけを見る。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine, plain } from '../helpers/engine.mjs';

const { META, EP, ctx } = engine();
const RAW = EP.lib;
// 配列・オブジェクトを返す関数は、こちらの値に写してから比べる
const LIB = { ...RAW, innerRect: (...a) => plain(RAW.innerRect(...a)), partialPts: (...a) => plain(RAW.partialPts(...a)), edgeGeometry: (...a) => plain(RAW.edgeGeometry(...a)) };
const NEW_ICONS = ['database', 'server', 'cloud', 'queue', 'browser', 'phone', 'gear', 'api'];

describe('部品: 項目と状態', () => {
  test('形・太い輪郭・最初の状態・点線・両向きが、書ける項目にある', () => {
    ['shape', 'thick', 'solid', 'state'].forEach(k => assert.ok(META.KEYS.node.includes(k), `node.${k}`));
    ['dotted', 'state'].forEach(k => assert.ok(META.KEYS.edge.includes(k), `edge.${k}`));
    assert.deepEqual(plain(META.SHAPES), ['circle', 'diamond', 'cylinder', 'flag', 'trapezoid', 'trapezoid-down', 'open']); // flag（旗）は第 2 回、台形は第 3 回の funnel・pyramid、open は dfd の保管所で足した（tests/engine/trapezoid.test.mjs・open-store.test.mjs）
    assert.deepEqual(plain(META.EDGE_ARROWS), ['end', 'none', 'both']);
    assert.ok(META.KEYS.scene.includes('figures'));
  });

  test('✓ の無い普通の見た目 plain を状態として選べる', () => {
    assert.ok(META.SKINS.includes('plain'));
    assert.ok(META.STATES.includes('plain'));
  });

  test('アイコン 8 個（データベース・サーバー・クラウド・キュー・ブラウザ・スマホ・歯車・API）が、今の描き方（色はクラスと変数）で足されている', () => {
    NEW_ICONS.forEach(name => {
      assert.ok(META.ICON_NAMES.includes(name), name);
      const svg = ctx.EP_ICONS.ICONS[name];
      assert.ok(/class="[sfawo ]+"/.test(svg), `${name}: .s・.f・.a・.w・.o のクラスで描く`);
      assert.ok(!/#[0-9a-fA-F]{3,6}\b|rgb\(/.test(svg), `${name}: 色を直に書かない`);
    });
  });
});

describe('部品: 形の計算', () => {
  const box = (shape, extra) => ({ id: 'n', kind: 'box', x: 100, y: 300, w: 200, h: 120, shape, ...extra });

  test('中の四角: 丸は 1/√2、ひし形は 1/2、円柱はふたの分を除く', () => {
    const c = LIB.innerRect(box('circle'));
    assert.ok(Math.abs(c.w - 200 / Math.SQRT2) < 1e-6 && Math.abs(c.h - 120 / Math.SQRT2) < 1e-6);
    assert.ok(Math.abs(c.x + c.w / 2 - 200) < 1e-6 && Math.abs(c.y + c.h / 2 - 360) < 1e-6);
    const d = LIB.innerRect(box('diamond'));
    assert.deepEqual([d.x, d.y, d.w, d.h], [150, 330, 100, 60]);
    const ry = LIB.cylRy(120), y = LIB.innerRect(box('cylinder'));
    assert.deepEqual([y.x, y.y, y.w, y.h], [100, 300 + ry * 2, 200, 120 - ry * 3]);
    assert.deepEqual(LIB.innerRect(box(undefined)), { x: 100, y: 300, w: 200, h: 120 });
  });

  test('形の内か外か（線の横切りの検査に使う）', () => {
    assert.ok(LIB.insideShape(box('circle'), 200, 360));
    assert.ok(!LIB.insideShape(box('circle'), 105, 305), '丸の外の角');
    assert.ok(!LIB.insideShape(box('diamond'), 120, 320), 'ひし形の外の角');
    assert.ok(LIB.insideShape(box('diamond'), 200, 340));
    assert.ok(LIB.insideShape(box(undefined), 105, 305));
  });

  test('線は形の縁につながる（丸・ひし形の真ん中でない高さでも、縁から 10px 手前で止まる）', () => {
    const A = { id: 'a', kind: 'box', x: 400, y: 280, w: 200, h: 80 };
    [['circle', (x, y) => ((x - 200) / 100) ** 2 + ((y - 360) / 60) ** 2], ['diamond', (x, y) => Math.abs(x - 200) / 100 + Math.abs(y - 360) / 60]].forEach(([shape, f]) => {
      const B = box(shape);
      const geo = LIB.edgeGeometry({ from: 'a', to: 'n', fromSide: 'l', toSide: 'r' }, { a: A, n: B });
      const end = { x: geo.pts[geo.pts.length - 1].x, y: geo.pts[geo.pts.length - 1].y };
      assert.ok(Math.abs(end.y - 330) < 1e-6, `${shape}: 高さ ${end.y}（重なる高さの真ん中 330）`);
      // 矢印の先（線の端の手前）から 10px（GAP）左に戻ると縁の上
      const tip = { x: end.x - (LIB.ARROW_L - 4), y: end.y };
      assert.ok(Math.abs(f(tip.x - LIB.GAP, tip.y) - 1) < 0.02, `${shape}: 縁から 10px 手前でない（${tip.x}）`);
    });
  });

  test('両向きの矢印: 両端に矢印の三角、線は両端とも三角の分だけ短い', () => {
    const A = { id: 'a', kind: 'box', x: 100, y: 300, w: 200, h: 100 }, B = { id: 'b', kind: 'box', x: 600, y: 300, w: 200, h: 100 };
    const one = LIB.edgeGeometry({ from: 'a', to: 'b' }, { a: A, b: B });
    const both = LIB.edgeGeometry({ from: 'a', to: 'b', arrow: 'both' }, { a: A, b: B });
    assert.equal(one.arrow2, null);
    assert.ok(both.arrow && both.arrow2);
    assert.equal(both.arrow, one.arrow);
    assert.ok(Math.abs(both.pts[0].x - (one.pts[0].x + LIB.ARROW_L - 4)) < 1e-6);
    assert.ok(both.arrow2.startsWith(`${one.pts[0].x},`), '始まりの三角の先が線の始まり');
  });

  test('線を途中まで描く（点線の線が伸びるとき）', () => {
    const pts = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }];
    assert.deepEqual(LIB.partialPts(pts, 0.25), [{ x: 0, y: 0 }, { x: 50, y: 0 }]);
    assert.deepEqual(LIB.partialPts(pts, 0.75), [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }]);
    assert.deepEqual(LIB.partialPts(pts, 1), pts);
  });

  test('箱の見積もり: 丸は √2 倍、ひし形は 2 倍、円柱はふたの分だけ高い', () => {
    const base = { kind: 'box', x: 0, y: 0, w: 300, h: 160, label: '成功？', size: 30 };
    const need = s => META.contentNeed({ ...base, shape: s }, [{ text: base.label, size: 30 }], false, META.MARGIN, META.textUnits);
    const r = need(undefined), c = need('circle'), d = need('diamond'), y = need('cylinder');
    assert.ok(Math.abs(c.w - r.w * Math.SQRT2) < 1e-6 && Math.abs(c.h - r.h * Math.SQRT2) < 1e-6);
    assert.ok(Math.abs(d.w - r.w * 2) < 1e-6 && Math.abs(d.h - r.h * 2) < 1e-6);
    assert.equal(y.w, r.w);
    assert.ok(Math.abs(y.h - (r.h + LIB.cylRy(160) * 3)) < 1e-6);
  });
});
