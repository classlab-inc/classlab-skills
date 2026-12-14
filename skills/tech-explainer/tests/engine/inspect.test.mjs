// engine/inspect.js の形のある箱の見方（check の「線が … を横切る」と「余白が足りない」）のテスト。
//   hits: 形（丸・ひし形）のある箱は、形の中に入ったときだけ横切りに数える（角の外を通る線は数えない）
//   innerOf: 字と枠の余白は、形の内側の四角（丸 1/√2・ひし形 1/2・円柱はふたと底を除く）で測る。縮んだ箱は同じ割合で縮める
// 壊して確かめた: hits の形の分かれ道を外す・innerOf が外の四角を返す、のどちらでもこのテストが落ちる
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine, plain } from '../helpers/engine.mjs';

const { ctx, EP } = engine();
const E0 = ctx.EP_INSPECT;
// vm の中で作った値は元（prototype）が違うので、比べる前にこちらの値に写す
const I = { hits: (...a) => E0.hits(...a), innerOf: nd => plain(E0.innerOf(nd)) };
const R = { x: 100, y: 100, w: 200, h: 200 };

describe('inspect: 線の横切り（hits）', () => {
  test('丸: 外の四角の角（丸の外）は数えず、丸の中は数える', () => {
    const ob = { r: R, shape: 'circle' };
    assert.equal(I.hits(ob, 110, 110), false, '丸の角の外を横切りに数える');
    assert.equal(I.hits(ob, 200, 200), true);
    assert.equal(I.hits(ob, 200, 105), true, '丸の上の端の近く（中）を数えない');
  });

  test('ひし形: 角の外は数えず、真ん中は数える。形の無い箱は四角で見る', () => {
    assert.equal(I.hits({ r: R, shape: 'diamond' }, 120, 120), false);
    assert.equal(I.hits({ r: R, shape: 'diamond' }, 200, 200), true);
    assert.equal(I.hits({ r: R }, 110, 110), true, '四角の箱の角を数えない');
    assert.equal(I.hits({ r: R }, 90, 110), false);
  });
});

describe('inspect: 字の余白を測る四角（innerOf）', () => {
  const nd = (shape, r = R, h = 200) => ({ r, n: { shape, h } });
  test('丸は 1/√2・ひし形は 1/2・円柱はふたと底を除く・形の無い箱は外の四角', () => {
    const c = I.innerOf(nd('circle'));
    assert.ok(Math.abs(c.w - 200 / Math.SQRT2) < 1e-6 && Math.abs(c.x - (100 + (200 - 200 / Math.SQRT2) / 2)) < 1e-6, JSON.stringify(c));
    assert.deepEqual(I.innerOf(nd('diamond')), { x: 150, y: 150, w: 100, h: 100 });
    const ry = EP.lib.cylRy(200), cyl = I.innerOf(nd('cylinder'));
    assert.deepEqual(cyl, { x: 100, y: 100 + 2 * ry, w: 200, h: 200 - 3 * ry });
    assert.deepEqual(I.innerOf({ r: R, n: {} }), R);
  });

  test('縮んだ円柱（pop の途中など）は、ふたも同じ割合で縮める', () => {
    const half = { x: 150, y: 150, w: 100, h: 100 };
    const ry = EP.lib.cylRy(200) * 0.5;
    assert.deepEqual(I.innerOf(nd('cylinder', half, 200)), { x: 150, y: 150 + 2 * ry, w: 100, h: 100 - 3 * ry });
  });
});
