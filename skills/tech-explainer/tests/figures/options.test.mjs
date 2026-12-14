// 型 options（案の比較）のテスト。元の tech（pattern-gallery 44）: 案ごとの縦長の枠を横に並べ、上に題、真ん中に上から下への小さな構成図、
// 下に 1 行の評価（良い案は強調、ほかは警告の色）。おすすめの案（pick）は太い強調の枠と、上の丸い札。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { engine, SCENE_FILE } from '../helpers/engine.mjs';
import { expandOne, byId, assertInArea, assertNoOverlap, assertFigureError, assertLinesClear, edgeGeometries, gapOf, outline } from '../helpers/figures.mjs';
import { SKILL } from '../../scripts/lib/engine-files.mjs';
import { loadExplainer } from '../../scripts/build.mjs';

const E = engine();
const { META } = E;
const DEPTH = META.DEPTH.on ? META.DEPTH.size : 0;
const GAP = META.MARGIN.gap;
const INSET = META.MARGIN.inset;
const OPTIONS = [
  { title: '案 1 いまの形', pick: 'おすすめ', nodes: [{ label: 'C', tone: 'sol', edge: 'RunTask' }, { label: 'W', tone: 'hi' }],
    side: { of: 2, label: 'Q', shape: 'store', edge: '取りに行く' }, verdict: '費用ほぼ 0 円', good: true },
  { title: '案 2 毎回起動', nodes: [{ label: 'C', tone: 'sol', edge: 'ジョブ指定' }, { label: 'W', tone: 'hi', note: '20 件で終了' }], verdict: '20 件ごとに起動' },
  { title: '案 3 常駐', nodes: [{ label: 'C', tone: 'sol' }, { label: '指示箱', shape: 'store' }, { label: 'W（常駐）', tone: 'hi' }], verdict: '1 本 月 10,000 円' },
];
const FIG = { id: 'o', type: 'options', options: OPTIONS };
const run = (extra, sceneExtra) => expandOne(META, { ...FIG, ...extra }, sceneExtra);
const inner = n => n.kind !== 'frame';

describe('options: 並べ方', () => {
  test('名前が決まる（枠 k・題 k.title・箱 k.j・横の箱 k.side・注記 k.j.note・評価 k.verdict／線 k.j-(j+1)・k.j-side）', () => {
    const out = run({});
    const ids = out.nodes.map(n => n.id);
    ['o.1', 'o.1.title', 'o.1.1', 'o.1.2', 'o.1.side', 'o.1.verdict', 'o.2.2.note', 'o.3.3'].forEach(id => assert.ok(ids.includes(id), `${id} が無い`));
    assert.deepEqual(out.edges.map(e => e.id).sort(), ['o.1.1-2', 'o.1.2-side', 'o.2.1-2', 'o.3.1-2', 'o.3.2-3']);
  });

  test('既定と決めた置き場所に収まる（おすすめの札の出っ張りを含む）', () => {
    assertInArea(run({}).nodes, META.FIGURE_AREA, DEPTH);
    const area = [140, 280, 1660, 600]; // 既定より狭い置き場所（線の横の札を 24px にしてからは、幅 1600 では案 1 の構成図〈約 526px〉が枠に入らない）
    const out = run({ area });
    assertInArea(out.nodes, area, DEPTH);
    const f = byId(out.nodes)['o.1'];
    assert.ok(f.y - 23 >= area[1], 'おすすめの札が置き場所の上に出る');
  });

  // 枠（frame）は厚みを持たないので、枠のあいだは箱と箱の決まり MARGIN.gap（24px）だけ空ける（厚みを足すと、厚み 10px の dark で
  // 見本 12 の案 1 の構成図が枠に 1px 入らなかった）
  test('枠のあいだは MARGIN.gap（厚みを足さない）。厚みの大きいテーマ（dark 10px）でも見本 12 の案が枠に入る', () => {
    const n = byId(run({}).nodes);
    assert.equal(n['o.2'].x - (n['o.1'].x + n['o.1'].w), GAP);
    const dark = engine(loadExplainer(join(SKILL, 'examples', 'figures'), 'dark'));
    assert.equal(dark.META.DEPTH.size, 10);
    const sample = [
      { title: '案 1 いまの形', pick: 'おすすめ', nodes: [{ label: 'cron', tone: 'sol', edge: '呼ぶ' }, { label: 'Vercel', tone: 'hi' }],
        side: { of: 2, label: 'Vault', shape: 'store', edge: '読む' }, verdict: '費用ほぼ 0 円', good: true },
      { title: '案 2 毎回起動', nodes: [{ label: 'cron', tone: 'sol', edge: 'ジョブ指定' }, { label: 'Worker', tone: 'hi', note: '20 件で終了' }], verdict: '20 件ごとに起動' },
      { title: '案 3 常駐', nodes: [{ label: 'cron', tone: 'sol' }, { label: '指示箱', shape: 'store' }, { label: 'Worker（常駐）', tone: 'hi' }], verdict: '月 10,000 円' },
    ];
    const out = expandOne(dark.META, { id: 'o', type: 'options', options: sample });
    assertInArea(out.nodes, dark.META.FIGURE_AREA, 10);
  });

  test('枠は横に等幅で並び、中の箱は枠の内側から 16px 以上。箱どうしは重ならない', () => {
    const out = run({}), n = byId(out.nodes);
    assert.equal(n['o.1'].w, n['o.2'].w);
    assert.ok(n['o.2'].x > n['o.1'].x + n['o.1'].w && n['o.3'].x > n['o.2'].x + n['o.2'].w);
    assertNoOverlap(out.nodes.filter(x => x.kind === 'frame'), GAP, 0);
    // 注記（k.j.note）は箱のすぐ下（厚みから 12px）に置く（構成図の箱の補足。見出しのような 24px は空けない）
    assertNoOverlap(out.nodes.filter(x => inner(x) && !x.id.endsWith('.note')), GAP, DEPTH);
    out.nodes.filter(x => x.id.endsWith('.note')).forEach(t => assert.ok(gapOf(outline(n[t.id.replace(/\.note$/, '')], DEPTH), t) >= 12, `${t.id} が箱に近い`));
    out.nodes.filter(inner).forEach(b => {
      const f = n[b.id.split('.').slice(0, 2).join('.')], o = outline(b, DEPTH);
      assert.ok(o.x - f.x >= INSET && f.x + f.w - (o.x + o.w) >= INSET && o.y - f.y >= INSET && f.y + f.h - (o.y + o.h) >= INSET, `${b.id} が枠 ${f.id} の内側に収まらない`);
    });
  });

  test('上に題、真ん中に上から下への構成図（同じ縦の線）、下に評価。横の箱は of 番目の箱の右で同じ高さ', () => {
    const n = byId(run({}).nodes);
    [1, 2, 3].forEach(k => {
      assert.ok(n[`o.${k}.title`].y + n[`o.${k}.title`].h + GAP <= n[`o.${k}.1`].y);
      assert.ok(n[`o.${k}.verdict`].y >= n[`o.${k}.2`].y + n[`o.${k}.2`].h + GAP);
    });
    const cx = b => b.x + b.w / 2;
    assert.ok(Math.abs(cx(n['o.3.1']) - cx(n['o.3.3'])) < 1);
    assert.ok(n['o.3.2'].y > n['o.3.1'].y && n['o.3.3'].y > n['o.3.2'].y);
    assert.ok(n['o.1.side'].x > n['o.1.2'].x + n['o.1.2'].w);
    assert.ok(Math.abs((n['o.1.side'].y + n['o.1.side'].h / 2) - (n['o.1.2'].y + n['o.1.2'].h / 2)) < 1);
    assert.ok(n['o.2.2.note'].y >= n['o.2.2'].y + n['o.2.2'].h, '注記が箱の下にない');
  });

  test('見た目: tone sol は水色の塗り、hi は薄い水色、store は円柱、おすすめは札（lime・真ん中）、ほかの枠は灰', () => {
    const n = byId(run({}).nodes);
    assert.equal(n['o.1.1'].fill, 'accent');
    assert.equal(n['o.1.2'].fill, 'accentTint');
    assert.equal(n['o.1.side'].shape, 'cylinder');
    assert.equal(n['o.3.2'].shape, 'cylinder');
    assert.equal(n['o.1'].kind, 'frame');
    assert.equal(n['o.1'].label, 'おすすめ');
    assert.equal(n['o.1'].tagTone, 'lime');
    assert.equal(n['o.1'].tagPos, 'center');
    assert.equal(n['o.1'].tone, undefined);
    assert.equal(n['o.2'].tone, 'gray');
    assert.equal(n['o.1.title'].kind, 'text');
  });

  test('評価: good は強調のマーカー（mark）、ほかは警告の色（tone warn）', () => {
    const n = byId(run({}).nodes);
    assert.equal(n['o.1.verdict'].mark, '費用ほぼ 0 円');
    assert.equal(n['o.1.verdict'].tone, undefined);
    assert.equal(n['o.2.verdict'].tone, 'warn');
  });

  test('線: 構成図は下向き（札は線の右）、横の箱へは右向き（札は線の上）。線は箱と札を横切らない', () => {
    const out = run({}), e = byId(out.edges);
    assert.equal(e['o.1.1-2'].labelPos, 'right');
    assert.equal(e['o.1.1-2'].label, 'RunTask');
    assert.equal(e['o.1.2-side'].labelPos, 'above');
    assertLinesClear(E, { ...out, nodes: out.nodes.filter(inner) }); // 枠（frame）の中の札は枠と重なってよい
    // 札は枠の中（内側から 8px 以上）
    const n = byId(out.nodes);
    edgeGeometries(E, out).filter(g => g.label).forEach(g => {
      const f = n[g.e.id.split('.').slice(0, 2).join('.')];
      assert.ok(g.label.x >= f.x + 8 && g.label.x + g.label.w <= f.x + f.w - 8, `${g.e.id} の札が枠からはみ出す`);
      out.nodes.filter(x => x.kind === 'text').forEach(t => assert.ok(gapOf(g.label, t) >= 8, `${g.e.id} の札が ${t.id} に近い`));
    });
  });

  test('箱は字（と ✓ の分）より大きい', () => {
    run({}).nodes.filter(n => n.kind === 'box').forEach(n => {
      const need = META.contentNeed(n, [{ text: n.label, size: n.size }], true, META.MARGIN, META.textUnits);
      assert.ok(need.w <= n.w + 1 && need.h <= n.h + 1, `${n.id}: 要る ${Math.round(need.w)}×${Math.round(need.h)} / ${n.w}×${n.h}`);
    });
  });
});

describe('options: データの間違い', () => {
  test('案の数（2〜3）・箱の数（1〜4）', () => {
    assertFigureError(() => run({ options: [OPTIONS[0]] }), [SCENE_FILE, '図 o', 'options', '2']);
    assertFigureError(() => run({ options: [...OPTIONS, OPTIONS[1]] }), [SCENE_FILE, '図 o', 'options は 3 個まで']);
    const five = Array.from({ length: 5 }, (_, i) => ({ label: `N${i}` }));
    assertFigureError(() => run({ options: [{ title: 'a', nodes: five }, OPTIONS[1]] }), [SCENE_FILE, '図 o', 'options[0].nodes は 4 個まで']);
  });
  test('title・nodes が無い／tone・shape の値が違う／side の of が箱の番号でない', () => {
    assertFigureError(() => run({ options: [{ nodes: [{ label: 'C' }] }, OPTIONS[1]] }), [SCENE_FILE, '図 o', 'options[0]', 'title']);
    assertFigureError(() => run({ options: [{ title: 'a', nodes: [] }, OPTIONS[1]] }), [SCENE_FILE, '図 o', 'options[0].nodes']);
    assertFigureError(() => run({ options: [{ title: 'a', nodes: [{ label: 'C', tone: 'red' }] }, OPTIONS[1]] }), [SCENE_FILE, '図 o', 'options[0].nodes[0].tone']);
    assertFigureError(() => run({ options: [{ title: 'a', nodes: [{ label: 'C' }], side: { of: 3, label: 'Q' } }, OPTIONS[1]] }), [SCENE_FILE, '図 o', 'options[0].side', 'of']);
  });
  // 辞書 TONES を普通のオブジェクトで引いていたので、元（prototype）の名前 constructor・toString が通った（2026-12-10 のレビュー）
  test('tone に constructor・toString などの元の名前を書いても通さない', () => {
    for (const v of ['constructor', 'toString', '__proto__', 'valueOf']) {
      assertFigureError(() => run({ options: [{ title: 'a', nodes: [{ label: 'C', tone: v }] }, OPTIONS[1]] }), [SCENE_FILE, '図 o', 'options[0].nodes[0].tone', `「${v}」`]);
    }
  });
  test('置き場所に入らない（幅・高さ）', () => {
    assertFigureError(() => run({ area: [100, 270, 600, 600] }), [SCENE_FILE, '図 o', '置き場所に入らない', '幅']);
    assertFigureError(() => run({ area: [100, 270, 1700, 330] }), [SCENE_FILE, '図 o', '置き場所に入らない', '高さ']);
  });
});

describe('options: 決まった動き', () => {
  const motionOf = (step, extra) => run(extra || {}, { steps: [{ caption: '一', motion: [step] }] }).steps[0];

  test('reveal: 枠と題が順に出る → 構成図の線が伸びて箱が出る → 評価 → おすすめの枠が光る（active）と波紋', () => {
    const s = motionOf({ do: 'reveal', on: 'o', at: 0.2 });
    const at = (id, d = 'pop') => s.motion.find(m => m.on === id && m.do === d).at;
    assert.equal(at('o.1'), 0.2);
    assert.ok(at('o.2') > at('o.1') && at('o.3') > at('o.2'));
    assert.ok(at('o.1.1') > at('o.3.title'), '構成図が枠を全部出す前に出る');
    assert.ok(at('o.1.1-2', 'grow') > at('o.1.1') && at('o.1.2') > at('o.1.1-2', 'grow'));
    assert.ok(at('o.1.verdict') > at('o.3.3'), '評価が構成図を全部出す前に出る');
    assert.equal(s.set['o.1'], 'active');
    assert.ok(s.delay['o.1'] > at('o.3.verdict'));
    assert.ok(s.motion.some(m => m.do === 'ripple' && m.on === 'o.1'));
    assert.equal(s.set['o.2'], undefined);
  });

  // verdict は省いてよい（検証と並べ方）のに、reveal が必ず「k.verdict」を出そうとして「無い名前」で止まった（2026-12-10 のレビュー）
  test('reveal: verdict の無い案は評価を出さない（一部の案だけ・全部の案に無い、のどちらでも止まらない）', () => {
    const noVerdict = ({ verdict, good, ...o }) => o;
    const some = motionOf({ do: 'reveal', on: 'o' }, { options: [OPTIONS[0], noVerdict(OPTIONS[1]), OPTIONS[2]] });
    const pops = s => s.motion.filter(m => m.do === 'pop' && /\.verdict$/.test(m.on)).map(m => m.on);
    assert.deepEqual(pops(some), ['o.1.verdict', 'o.3.verdict']);
    // 評価を出す案だけで順に間を空ける（出さない案の分を空けない）
    const at = id => some.motion.find(m => m.on === id && m.do === 'pop').at;
    assert.equal(Math.round((at('o.3.verdict') - at('o.1.verdict')) * 1000) / 1000, 0.25);
    const none = motionOf({ do: 'reveal', on: 'o' }, { options: OPTIONS.map(noVerdict) });
    assert.deepEqual(pops(none), []);
    // 評価の拍を足さない（構成図の最後の箱のすぐ次の拍でおすすめが光る）
    const last = Math.max(...none.motion.filter(m => m.do === 'pop').map(m => m.at));
    assert.ok(none.delay['o.1'] - last <= 0.5 + 1e-9, `評価の無い拍が空いた（最後の pop ${last}・光る ${none.delay['o.1']}）`);
  });

  test('trace（card: o.3）: その案の構成図を上から下へ。通った箱は済み、最後の箱は今ここ、通った線は光る', () => {
    const s = motionOf({ do: 'trace', on: 'o', card: 'o.3' });
    assert.equal(s.set['o.3.1'], 'done');
    assert.equal(s.set['o.3.2'], 'done');
    assert.equal(s.set['o.3.3'], 'active');
    assert.equal(s.set['o.3.1-2'], 'active');
    assert.ok(s.delay['o.3.3'] > s.delay['o.3.2']);
    assert.ok(!Object.keys(s.set).some(k => k.startsWith('o.1') || k.startsWith('o.2')));
    assertFigureError(() => motionOf({ do: 'trace', on: 'o', card: 'o.7' }), [SCENE_FILE, '図 o', 'card']);
    assertFigureError(() => motionOf({ do: 'trace', on: 'o' }), [SCENE_FILE, '図 o', 'card']);
  });

  test('build と同じ検証の通る部品だけになる', () => {
    const raw = { no: 1, title: '見出し', figures: [{ ...FIG }], steps: [{ caption: '一', motion: [{ do: 'reveal', on: 'o' }] }, { caption: '二', motion: [{ do: 'trace', on: 'o', card: 'o.1' }] }] };
    const sc = META.normalizeScene(raw, SCENE_FILE);
    sc.steps.forEach(st => st.motion.forEach(m => assert.ok(META.MOTIONS.includes(m.do))));
    assert.ok(sc.dur > 4 && sc.dur < 25, `場面 ${sc.dur} 秒`);
  });
});
