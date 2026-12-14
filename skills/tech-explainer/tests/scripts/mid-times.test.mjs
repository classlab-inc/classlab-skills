// check.mjs が動きの途中を撮る時刻（scripts/lib/mid-times.mjs）のテスト。札のある線の packet が札を通る時刻を撮らないと、
// engine が札の手前で packet を消さなくなっても check が気づかない（壊して確かめた: onLabel の時刻を外すと、このテストが落ちる）。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { midTimes, EPS, MERGE, SWITCH_AT } from '../../scripts/lib/mid-times.mjs';

const HALF = { inOut: 0.5, out: 0.2, linear: 0.5 }; // 進みが 0.5 になる動きの割合（ease ごと。check はブラウザで解く）
const step = motion => ({ start: 10, end: 20, motion });
const near = (list, t) => list.some(x => Math.abs(x - t) < 1e-9);

describe('mid-times: 動きの途中を撮る時刻', () => {
  test('ステップの頭＋0.12 秒と、move・pop・packet・reorder の 1/3・2/3', () => {
    const ts = midTimes(step([{ do: 'pop', at: 1, dur: 0.9 }, { do: 'grow', at: 3, dur: 0.9 }, { do: 'set', at: 4 }]), HALF);
    assert.deepEqual(ts, [10 + SWITCH_AT, 11.3, 11.6]);
  });

  test('札のある線の packet（onLabel）は、進みが 0.5（札の所）になる時刻も撮る。ease ごとに halfQ を使い、無ければ inOut', () => {
    const on = midTimes(step([{ do: 'packet', at: 1, dur: 3, onLabel: true, ease: 'out' }]), HALF);
    assert.ok(near(on, 11 + 3 * HALF.out), `札を通る時刻が無い: ${on}`);
    const dflt = midTimes(step([{ do: 'packet', at: 1, dur: 3, onLabel: true }]), HALF);
    assert.ok(near(dflt, 11 + 3 * HALF.inOut), `ease の無い packet の札の時刻が無い: ${dflt}`);
    const off = midTimes(step([{ do: 'packet', at: 1, dur: 3, ease: 'out' }]), HALF);
    assert.ok(!near(off, 11 + 3 * HALF.out), '札の無い線でも札の時刻を撮る');
  });

  test('0.05 秒より近い時刻はまとめ、ステップの終わりの 0.04 秒前より後は撮らない', () => {
    // pop 0.6〜0.66 秒（1/3・2/3 は 0.02 秒差でまとまる）・move 8.5〜10 秒・pop 9.9〜10.02 秒（2/3 は終わりの 0.04 秒前より後）
    const ts = midTimes(step([{ do: 'pop', at: 0.6, dur: 0.06 }, { do: 'move', at: 8.5, dur: 1.5 }, { do: 'pop', at: 9.9, dur: 0.12 }]), HALF);
    ts.forEach((t, i) => { if (i) assert.ok(t - ts[i - 1] >= MERGE, `近い時刻が 2 つ: ${ts}`); });
    assert.ok(ts.every(t => t < 20 - EPS), `終わりの後を撮る: ${ts}`);
    assert.deepEqual(ts.map(t => Math.round(t * 1000) / 1000), [10.12, 10.62, 19, 19.5, 19.94]);
  });

  test('長さ 0 の動き・ほかの動きは撮らない', () => {
    assert.deepEqual(midTimes(step([{ do: 'pop', at: 1, dur: 0 }, { do: 'ripple', at: 1, dur: 1 }, { do: 'count', at: 1, dur: 2 }]), HALF), [10.12]);
  });
});
