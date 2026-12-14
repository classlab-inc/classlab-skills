// 型 gantt（時間軸。元の tech の gantt〈下に目盛りの軸・行ごとの細い帯・✕ と字〉と timeline の日程表〈上に期間の見出し・行ごとの太い角丸の帯〉）のテスト。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine, SCENE_FILE } from '../helpers/engine.mjs';
import { expandOne, byId, assertInArea, assertFigureError } from '../helpers/figures.mjs';

const { META } = engine();
const TICKS = ['18時', '21時', '0時', '3時', '6時', '9時', '12時', '15時'];
const ROWS = [
  { label: 'Sweep', bars: [{ from: 0, to: 7, dotted: true, text: '11/24 に消えていた' }] },
  { label: 'W #1', bars: [{ from: 0, to: 0.7, end: 'x', text: '20:08 降りる' }] },
  { label: 'W #3', bars: [{ from: 0, to: 3.4, end: 'x', text: '04:18 降りる' }] },
  { label: '処理', bars: [{ from: 0, to: 3.7, fill: 'accent' }, { from: 3.7, to: 6.2, fill: 'warnTint', text: '8 時間 停止', inside: true }, { from: 6.2, to: 7, fill: 'ink' }] },
];
const G = { id: 'g', type: 'gantt', ticks: TICKS, rows: ROWS };
const run = (extra, sceneExtra) => expandOne(META, { ...G, ...extra }, sceneExtra);
const PERIODS = { periods: ['1 か月目', '2 か月目', '3 か月目'], rows: [
  { label: '業務のヒアリング', bars: [{ from: 1, to: 1 }] },
  { label: '自動化の設計', bars: [{ from: 1, to: 2 }] },
  { label: '試験導入', bars: [{ from: 2, to: 3 }] },
  { label: '本格導入の準備', bars: [{ from: 3, to: 3 }] },
] };
const runP = extra => expandOne(META, { id: 'g', type: 'gantt', ...PERIODS, ...extra });
const ov = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 2 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 2;
const free = n => n.overlap === true || n.translucent === true;
// 重なってよい印の無い箱どうしは重ならない（帯どうしは接してよい）
function assertNoOverlapHard(nodes) {
  const xs = nodes.filter(n => !free(n));
  for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) assert.ok(!ov(xs[i], xs[j]), `${xs[i].id} と ${xs[j].id} が重なる`);
}

describe('gantt: 目盛りの軸（ticks）', () => {
  // x と w を別々に丸めると、続けて並ぶ帯が 1px 重なることがあった（図の大きさ auto で縮めた置き場所に並べた podcast の見本 20）
  test('続けて並ぶ帯（前の to が次の from）は、どの幅の置き場所でも端がぴったりそろう（重ならず、すき間も無い）', () => {
    for (let w = 1100; w <= 1720; w += 7) {
      const n = byId(run({ area: [100, 270, w, 600] }).nodes);
      assert.equal(n['g.4.1'].x + n['g.4.1'].w, n['g.4.2'].x, `幅 ${w}: g.4.1 と g.4.2`);
      assert.equal(n['g.4.2'].x + n['g.4.2'].w, n['g.4.3'].x, `幅 ${w}: g.4.2 と g.4.3`);
    }
  });

  test('名前: 軸 axis・目盛り tick.N と tick.N.label・行の名前 N・帯 N.M・✕ N.M.x・字 N.M.text', () => {
    const ids = run({}).nodes.map(n => n.id);
    ['g.axis', 'g.tick.1', 'g.tick.8', 'g.tick.1.label', 'g.1', 'g.1.1', 'g.1.1.text', 'g.2.1', 'g.2.1.x', 'g.2.1.text', 'g.4.2', 'g.4.3']
      .forEach(id => assert.ok(ids.includes(id), id));
    assert.ok(!ids.includes('g.4.2.text'), '帯の中の字（inside）は帯の label にする');
    assert.equal(byId(run({}).nodes)['g.4.2'].label, '8 時間 停止');
  });

  test('置き場所に収まり、重ならない（既定と決めた area）', () => {
    const out = run({});
    assertInArea(out.nodes, META.FIGURE_AREA, 0);
    assertNoOverlapHard(out.nodes);
    const area = [100, 300, 1500, 520];
    assertInArea(run({ area }).nodes, area, 0);
    assertNoOverlapHard(run({ area }).nodes);
  });

  test('帯の端は目盛りの場所（等間隔。小数は途中）、軸は下、行は上から順', () => {
    const n = byId(run({}).nodes), t = i => n[`g.tick.${i + 1}`].x + n[`g.tick.${i + 1}`].w / 2;
    const step = t(1) - t(0);
    assert.ok(Math.abs(t(7) - t(6) - step) < 1.5, "目盛りが等間隔でない");
    assert.ok(Math.abs(n['g.2.1'].x - t(0)) < 1.5);
    assert.ok(Math.abs(n['g.2.1'].x + n['g.2.1'].w - (t(0) + step * 0.7)) < 1.5);
    assert.ok(Math.abs(n['g.4.2'].x - (t(0) + step * 3.7)) < 1.5, '帯の始まり');
    assert.ok(n['g.axis'].y > n['g.4.1'].y + n['g.4.1'].h, '軸が行の下にない');
    assert.ok(n['g.2.1'].y > n['g.1.1'].y && n['g.3.1'].y > n['g.2.1'].y);
    assert.ok(n['g.1'].x + n['g.1'].w <= t(0), '行の名前が軸の左にない');
  });

  test('帯は kind: span（横長）。点線・塗り・中の字の帯は太い。✕ は警告の色の字、その右に等幅の字', () => {
    const n = byId(run({}).nodes);
    ['g.1.1', 'g.2.1', 'g.4.1', 'g.4.2'].forEach(id => { assert.equal(n[id].kind, 'span'); assert.ok(n[id].w > n[id].h); });
    assert.equal(n['g.1.1'].dotted, true);
    assert.equal(n['g.4.2'].fill, 'warnTint');
    assert.equal(n['g.4.3'].fill, 'ink');
    assert.ok(n['g.4.2'].h > n['g.4.1'].h, '中の字の帯が太くない');
    assert.equal(n['g.2.1.x'].label, '✕');
    assert.equal(n['g.2.1.x'].tone, 'warn');
    assert.ok(n['g.2.1.text'].x > n['g.2.1.x'].x + n['g.2.1.x'].w);
    assert.equal(n['g.2.1.text'].font, 'mono');
    assert.ok(n['g.1.1.text'].y + n['g.1.1.text'].h <= n['g.1.1'].y, '✕ の無い字は帯の上');
  });
});

describe('gantt: 期間の見出し（periods。元の timeline の日程表）', () => {
  test('上に期間の見出し、区切りの点線（重なってよい）、行ごとに太い角丸の帯が後ろの行ほど濃い', () => {
    const out = runP({}), n = byId(out.nodes);
    assertInArea(out.nodes, META.FIGURE_AREA, 0);
    assertNoOverlapHard(out.nodes);
    assert.equal(n['g.period.1'].label, '1 か月目');
    assert.ok(n['g.period.1'].y + n['g.period.1'].h <= n['g.1.1'].y);
    assert.equal(n['g.div.1'].dotted, true);
    assert.equal(n['g.div.1'].overlap, true);
    assert.ok(n['g.div.1'].h > n['g.div.1'].w, '区切りが縦でない');
    assert.equal(n['g.sep.0'].overlap, true);
    assert.equal(n['g.1.1'].fill, 'accentTint');
    assert.equal(n['g.4.1'].fill, 'ink');
    assert.ok(n['g.1.1'].h >= 48);
    // 2 か月にまたがる帯は、1 か月の帯の約 2 倍
    assert.ok(n['g.2.1'].w > n['g.1.1'].w * 1.9);
    assert.ok(n['g.3.1'].x > n['g.2.1'].x);
  });
});

describe('gantt: データの間違い', () => {
  test('ticks と periods はどちらか 1 つ', () => {
    assertFigureError(() => run({ periods: ['a', 'b'] }), [SCENE_FILE, '図 g', 'ticks', 'periods']);
    assertFigureError(() => expandOne(META, { id: 'g', type: 'gantt', rows: ROWS }), [SCENE_FILE, '図 g', 'ticks', 'periods']);
  });
  test('数の上限（ticks 2〜10・rows 1〜6・bars 1〜3）', () => {
    assertFigureError(() => run({ ticks: Array.from({ length: 11 }, (_, i) => `${i}`) }), [SCENE_FILE, '図 g', 'ticks は 10 個まで']);
    assertFigureError(() => run({ rows: Array.from({ length: 7 }, (_, i) => ({ label: `r${i}`, bars: [{ from: 0, to: 1 }] })) }), ['rows は 6 個まで']);
    assertFigureError(() => run({ rows: [{ label: 'a', bars: [0, 1, 2, 3].map(i => ({ from: i, to: i + 0.5 })) }] }), ['rows[0].bars は 3 個まで']);
  });
  test('帯の範囲（from < to・目盛りの中・同じ行で重ならない・periods は 1 始まりの整数）', () => {
    assertFigureError(() => run({ rows: [{ label: 'a', bars: [{ from: 2, to: 1 }] }] }), ['rows[0].bars[0]', 'from', 'to']);
    assertFigureError(() => run({ rows: [{ label: 'a', bars: [{ from: 0, to: 9 }] }] }), ['rows[0].bars[0]', '0〜7']);
    assertFigureError(() => run({ rows: [{ label: 'a', bars: [{ from: 0, to: 3 }, { from: 2, to: 4 }] }] }), ['rows[0].bars[1]', '重なる']);
    assertFigureError(() => runP({ rows: [{ label: 'a', bars: [{ from: 0, to: 1 }] }] }), ['rows[0].bars[0]', '1〜3']);
  });
  test('知らない項目・値（end は x だけ、fill は塗りの名前）', () => {
    assertFigureError(() => run({ rows: [{ label: 'a', bars: [{ from: 0, to: 1, end: 'o' }] }] }), ['end']);
    assertFigureError(() => run({ rows: [{ label: 'a', bars: [{ from: 0, to: 1, fill: 'pink' }] }] }), ['fill']);
    assertFigureError(() => run({ rows: [{ label: 'a', bars: [{ from: 0, to: 1, color: 'x' }] }] }), ['知らない項目「color」']);
  });
  test('入らない（中の字が帯に・✕ の字が右に・行の高さ）', () => {
    assertFigureError(() => run({ rows: [{ label: 'a', bars: [{ from: 0, to: 0.3, inside: true, text: 'とても長い字が入らない' }] }] }), ['帯の中の字', '入らない']);
    assertFigureError(() => run({ rows: [{ label: 'a', bars: [{ from: 0, to: 7, end: 'x', text: '右に置けない長い字' }] }] }), ['右', '入らない']);
    assertFigureError(() => run({ area: [100, 300, 1700, 160] }), ['置き場所に入らない', '高さ']);
  });
});

describe('gantt: 決まった動き', () => {
  test('reveal: 軸 → 目盛り → 帯が時刻の順に左から伸び、伸びきってから ✕ と字が出る', () => {
    const out = run({}, { steps: [{ caption: '流れです。', motion: [{ do: 'reveal', on: 'g' }] }] });
    const m = out.steps[0].motion, at = (d, on) => (m.find(x => x.do === d && x.on === on) || {}).at;
    assert.ok(at('grow', 'g.axis') < at('pop', 'g.tick.1'));
    assert.ok(at('grow', 'g.2.1') < at('grow', 'g.4.2'), '時刻の早い帯が先に伸びない');
    assert.ok(at('grow', 'g.4.2') < at('grow', 'g.4.3'));
    const grow = m.find(x => x.do === 'grow' && x.on === 'g.2.1');
    assert.ok(at('pop', 'g.2.1.x') >= grow.at + grow.dur - 1e-6, '✕ が伸びきる前に出る');
    assert.ok(at('pop', 'g.2') <= grow.at, '行の名前が帯より後');
    m.forEach(x => assert.ok(['pop', 'grow', 'ripple'].includes(x.do), x.do));
  });
  test('reveal の part: frame は軸と目盛りだけ、rows は決めた行だけ（軸を伸ばし直さない）', () => {
    const steps = [
      { caption: '軸です。', motion: [{ do: 'reveal', on: 'g', part: 'frame' }] },
      { caption: '行です。', motion: [{ do: 'reveal', on: 'g', rows: [2, 3] }] },
    ];
    const out = run({}, { steps });
    const on0 = out.steps[0].motion.map(x => x.on), on1 = out.steps[1].motion.map(x => x.on);
    assert.ok(on0.includes('g.axis') && !on0.some(id => /^g\.\d/.test(id)));
    assert.ok(on1.includes('g.2.1') && on1.includes('g.3.1.x') && !on1.includes('g.axis') && !on1.includes('g.4.1'));
    assertFigureError(() => run({}, { steps: [{ caption: 'x', motion: [{ do: 'reveal', on: 'g', rows: [9] }] }] }), ['rows', '1〜4']);
  });
  test('periods の reveal: 見出しと区切り → 行ごとに名前と帯', () => {
    const out = runP({}, {});
    const r = expandOne(META, { id: 'g', type: 'gantt', ...PERIODS }, { steps: [{ caption: '日程です。', motion: [{ do: 'reveal', on: 'g' }] }] });
    const m = r.steps[0].motion, at = (d, on) => (m.find(x => x.do === d && x.on === on) || {}).at;
    assert.ok(at('pop', 'g.period.1') < at('grow', 'g.1.1'));
    assert.ok(at('grow', 'g.div.1') < at('grow', 'g.1.1'));
    assert.ok(at('grow', 'g.1.1') < at('grow', 'g.2.1'));
    assert.ok(out.nodes.length > 0);
  });
  test('normalizeScene のあとの motion は今の部品だけ（span の grow を含む）', () => {
    const sc = META.normalizeScene({ no: 1, title: 't', figures: [G], steps: [{ caption: 'x', motion: [{ do: 'reveal', on: 'g' }] }] }, SCENE_FILE);
    sc.steps[0].motion.forEach(x => assert.ok(META.MOTIONS.includes(x.do), x.do));
  });
});
