// 型 erd（ER 図）のテスト: 表＝見出しの帯つきの表（kind: 'table'。列は等幅の字・PK・FK の札）、3 列×2 段の格子、
// 関係の線の端の記号（1＝短い縦線・多＝カラスの足）。元の tech（slidegen の ER 図 trial-types/05.png）の表し方に合わせる。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine, SCENE_FILE } from '../helpers/engine.mjs';
import { expandOne, byId, outline, gapOf, assertInArea, assertNoOverlap, assertFigureError, assertTracedEdges, assertLinesClear as linesClear,
  edgeGeometries } from '../helpers/figures.mjs';

const E = engine();
const { META, EP } = E;
const DEPTH = META.DEPTH.on ? META.DEPTH.size : 0;
const GAP = META.MARGIN.gap;
const END = 40;   // 端の記号が乗る、線の端のまっすぐな所の下限
const LANE = 24;  // 同じすき間を通る線どうしのずれ
const PORT_MIN = 40; // 1 つの辺につなぐ所どうしのへだたりの下限
const SIDE_OFF = 26; // 線の横の札と線のへだたり（engine/lib.js の SIDE_LABEL.off）
const ENTITIES = [
  { name: '取込み元', columns: [{ name: 'id', key: 'PK' }, '種類', 'リポジトリ'] },
  { name: 'かたまり', columns: [{ name: 'id', key: 'PK' }, { name: '取込み元 id', key: 'FK' }, '本文'] },
  { name: 'つながり', columns: [{ name: 'id', key: 'PK' }, { name: 'から id', key: 'FK' }, { name: 'へ id', key: 'FK' }] },
  { name: 'ベクトル', columns: [{ name: 'かたまり id', key: 'PK' }, '中身（1024 次元）'], pos: 'r2c2' },
];
const RELATIONS = [
  { from: '取込み元', to: 'かたまり', card: '1:N' },
  { from: 'かたまり', to: 'つながり', card: '1:N' },
  { from: 'かたまり', to: 'ベクトル', card: '1:1' },
];
const ERD = { id: 'e', type: 'erd', entities: ENTITIES, relations: RELATIONS };
const TABLES = ['e.取込み元', 'e.かたまり', 'e.つながり', 'e.ベクトル'];
// 6 つの表を 2 段×3 列に置き、関係 7 本（横 2・縦 2・Z 1・コの字 2〈上の段と下の段〉）。仕様の「まだ確かめていないこと 6」の形
const FULL_E = [
  { name: '利用者', columns: [{ name: 'id', key: 'PK' }, '名前'] },
  { name: '注文', columns: [{ name: 'id', key: 'PK' }, { name: '利用者 id', key: 'FK' }] },
  { name: '商品', columns: [{ name: 'id', key: 'PK' }, '値段'] },
  { name: '住所', columns: [{ name: 'id', key: 'PK' }, '町'] },
  { name: '明細', columns: [{ name: 'id', key: 'PK' }, '数'] },
  { name: '在庫', columns: [{ name: 'id', key: 'PK' }, '数'] },
];
const FULL_R = [
  { from: '利用者', to: '注文', card: '1:N' },                    // 横（隣）
  { from: '商品', to: '注文', card: '1:N' },                      // 横（右から左）
  { from: '利用者', to: '住所', card: '1:N' },                    // 縦
  { from: '注文', to: '明細', card: '1:N' },                      // 縦
  { from: '商品', to: '明細', card: '1:N', label: '載る' },        // Z（右上から左下）
  { from: '利用者', to: '商品', card: 'N:M', label: '気に入る' },  // コの字（上の段の飛び越し。注文の下を通る）
  { from: '住所', to: '在庫', card: 'N:1' },                      // コの字（下の段の飛び越し。明細の上を通る）
];
const FULL = { id: 'e', type: 'erd', entities: FULL_E, relations: FULL_R };
const run = (extra, sceneExtra) => expandOne(META, { ...ERD, ...extra }, sceneExtra);
const runFull = extra => expandOne(META, { ...FULL, ...extra });
const tables = out => out.nodes.filter(n => n.kind === 'table');
const geoOf = (out, id) => EP.lib.edgeGeometry(byId(out.edges)[id], byId(out.nodes));
const segLens = pts => pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y));
const isAxis = pts => pts.slice(1).every((p, i) => Math.abs(p.x - pts[i].x) < 0.5 || Math.abs(p.y - pts[i].y) < 0.5);
// 曲がり角だけの点（同じ直線の上の折れ点を除く。札を置く区間を分けるための点は、見た目の形を変えない）
const corners = pts => pts.filter((p, i) => i === 0 || i === pts.length - 1 ||
  Math.abs((p.x - pts[i - 1].x) * (pts[i + 1].y - p.y) - (p.y - pts[i - 1].y) * (pts[i + 1].x - p.x)) > 0.5);
// 線が、両端の表のほかの表（厚みの所も。外形から 1px）と札の中を通らず、札はほかの箱と札から 8px 以上
const assertLinesClear = out => linesClear(E, out, { clear: 1 });

describe('erd: 表（kind table）', () => {
  // 図の大きさ auto は、area を縮めた置き場所で並べ直して大きくする。erd は狭い置き場所では表の幅をそろえずに字に合わせるので、
  // 型の keep（表の幅のそろい）で、そろいが崩れる倍率を選ばせない（見本 04 で 468px ×3 が 321・515・321px になった）
  test('auto で大きくしても、基準でそろえた表の幅はそろったまま（型の keep）', () => {
    const relations = RELATIONS.map((r, i) => (i ? r : { ...r, label: '分ける' }));
    const ents = ENTITIES.map(e => (e.pos ? { ...e, change: 'new' } : e));
    const widths = out => tables(out).map(n => n.w), even = ws => Math.max(...ws) - Math.min(...ws) <= 1;
    const base = run({ entities: ents, relations, size: 'fixed' }), auto = run({ entities: ents, relations, size: 'auto' });
    assert.ok(even(widths(base)), `基準の表の幅 ${widths(base).join('・')}`);
    assert.ok(even(widths(auto)), `表の幅 ${widths(auto).join('・')}`);
  });

  test('名前が決まる（表＝名前・行＝<表>.<n>・線＝<from>-<to>）。「1」「N」の字の箱は無い', () => {
    const out = run({});
    assert.deepEqual(tables(out).map(n => n.id).sort(), TABLES.slice().sort());
    assert.deepEqual(out.nodes.filter(n => n.kind !== 'table'), [], '表のほかの箱（「1」「N」の札）がある');
    assert.deepEqual(out.edges.map(e => e.id).sort(), ['e.かたまり-つながり', 'e.かたまり-ベクトル', 'e.取込み元-かたまり']);
    assert.deepEqual(byId(out.nodes)['e.かたまり'].lines.map(l => l.id), ['e.かたまり.1', 'e.かたまり.2', 'e.かたまり.3']);
  });

  test('表は kind table・名前は 28px・列は等幅の字の行（PK は濃い札・FK は白い札）', () => {
    const n = byId(run({}).nodes)['e.かたまり'];
    assert.equal(n.kind, 'table');
    assert.equal(n.font, 'mono');
    assert.equal(n.size, 28);
    assert.equal(n.label, 'かたまり');
    assert.deepEqual(n.lines.map(l => [l.text, l.tag || null, l.tagTone || null]), [['id', 'PK', 'dark'], ['取込み元 id', 'FK', 'light'], ['本文', 'PK', 'none']]);
  });

  // user の決定「PK・FK の札の無い行に見えない札を付けて行の高さをそろえる」。見えない札（tagTone 'none'）は場所だけ取るので、
  // 札の無い行も札のある行と同じ高さになり、列の名前の頭もそろう。図に PK・FK が 1 つも無ければ札は付けない
  test('図に PK・FK があれば、札の無い行に見えない札（tagTone none）を付ける。無ければ付けない', () => {
    const n = byId(run({}).nodes);
    assert.deepEqual(n['e.取込み元'].lines.map(l => l.tagTone || null), ['dark', 'none', 'none']);
    const bare = ENTITIES.map(e => ({ ...e, columns: e.columns.map(c => (typeof c === 'string' ? c : c.name)) }));
    tables(run({ entities: bare })).forEach(t => t.lines.forEach(l => assert.equal(l.tag, undefined, `${t.id}: ${l.text}`)));
  });

  test('change: new は太い輪郭＋右上の札「追加」（lime）、changed は「変更」（light）。書かない表は普通', () => {
    const ents = ENTITIES.map((e, i) => (i === 3 ? { ...e, change: 'new' } : i === 0 ? { ...e, change: 'changed' } : e));
    const n = byId(run({ entities: ents }).nodes);
    assert.deepEqual([n['e.ベクトル'].thick, n['e.ベクトル'].tag, n['e.ベクトル'].tagTone], [true, '追加', 'lime']);
    assert.deepEqual([n['e.取込み元'].thick, n['e.取込み元'].tag, n['e.取込み元'].tagTone], [true, '変更', 'light']);
    assert.ok(['right', 'left'].includes(n['e.ベクトル'].tagPos));
    assert.equal(n['e.かたまり'].thick, undefined);
    assert.equal(n['e.かたまり'].tag, undefined);
  });

  test('上の段の表の札（枠の上に 23px 出る）も area に収まる', () => {
    const ents = ENTITIES.map((e, i) => (i === 1 ? { ...e, change: 'new' } : e));
    const area = [100, 270, 1720, 600];
    const n = byId(run({ entities: ents, area }).nodes)['e.かたまり'];
    assert.ok(n.y - 23 >= area[1], `札の上 ${n.y - 23} が area の上 ${area[1]} より上`);
  });

  test('既定の置き場所と、決めた置き場所に収まる（厚みを含む）。表どうしは 24px 以上離れる', () => {
    [[run({}), META.FIGURE_AREA], [run({ area: [100, 270, 1300, 600] }), [100, 270, 1300, 600]], [runFull({}), META.FIGURE_AREA]].forEach(([out, area]) => {
      assertInArea(out.nodes, area, DEPTH);
      assertNoOverlap(tables(out), GAP, DEPTH);
    });
  });

  test('格子: 場所を書かない表は r1c1 から順に、pos を書いた表はその場所（r2c2 はかたまりの真下）。同じ段の表は上の端がそろう', () => {
    const n = byId(run({}).nodes);
    assert.equal(n['e.取込み元'].y, n['e.かたまり'].y);
    assert.equal(n['e.かたまり'].y, n['e.つながり'].y);
    assert.ok(n['e.取込み元'].x < n['e.かたまり'].x && n['e.かたまり'].x < n['e.つながり'].x);
    assert.equal(n['e.ベクトル'].x, n['e.かたまり'].x);
    assert.ok(n['e.ベクトル'].y > n['e.かたまり'].y + n['e.かたまり'].h);
  });

  // 元の ER 図は表の幅がそろい、高さは行の数で決まる。行の高さは札（PK・FK）のある行にそろえる（user の決定「札の無い行に見えない札を付けて
  // 行の高さをそろえる」の、並べ方の側。札の無い行も札の分の高さで数える）
  test('列の幅は、入るならそろう。行の数が同じ表は同じ高さ（札の無い行も札のある行の高さで数える）', () => {
    const n = byId(run({}).nodes);
    assert.equal(n['e.取込み元'].w, n['e.かたまり'].w);
    assert.equal(n['e.かたまり'].w, n['e.つながり'].w);
    assert.equal(n['e.取込み元'].h, n['e.つながり'].h, '3 行の表（札の行 1 つと 3 つ）の高さが違う');
    // そろえると入らないときは列ごとの幅（見えない札の分〈約 62px〉も行の幅に入るので、area は 1400px で試す）
    const wide = run({ area: [100, 270, 1400, 600], entities: [{ ...ENTITIES[0], columns: ['とても長い列の名前がここに入ります'] }, ...ENTITIES.slice(1)] });
    assertInArea(wide.nodes, [100, 270, 1400, 600], DEPTH);
    const W = byId(wide.nodes);
    assert.ok(W['e.取込み元'].w > W['e.かたまり'].w, `そろえずに列ごとの幅になる（${W['e.取込み元'].w} / ${W['e.かたまり'].w}）`);
  });

  test('箱は字（帯・行と区切り・✓ の分）より大きく、頭に札（PK・FK）のある行は 1 行 8px 足す', () => {
    [run({}), runFull({})].forEach(out => tables(out).forEach(n => {
      const need = META.contentNeed(n, [{ text: n.label, size: n.size }], true, META.MARGIN, META.textUnits);
      const tagged = n.lines.filter(l => l.tag && l.tagTone !== 'none').length;
      assert.ok(need.w <= n.w + 1, `${n.id}: 幅 ${n.w} / 要る ${Math.ceil(need.w)}`);
      assert.ok(n.h >= need.h + 8 * tagged, `${n.id}: 高さ ${n.h} / 要る ${Math.ceil(need.h)}＋札の行 ${tagged}×8`);
    }));
  });

  // 等幅の英字は engine の見積もり（0.6 字）より広く出ることがある。gitgraph の LATIN と同じ 1.3 倍（0.65 字）で見積もる
  test('列の英字は 0.65 字で見積もる（engine の 0.6 字に 1 字 0.05 字ずつ足す）', () => {
    const long = 'source_repository_full_name';
    const out = run({ entities: [{ name: '取込み元', columns: [{ name: 'id', key: 'PK' }, long] }, ENTITIES[1]], relations: [RELATIONS[0]] });
    const n = byId(out.nodes)['e.取込み元'];
    const need = META.contentNeed(n, [{ text: n.label, size: n.size }], true, META.MARGIN, META.textUnits);
    assert.ok(n.w >= need.w + long.length * 0.05 * 24 - 1, `幅 ${n.w} / 要る ${Math.ceil(need.w + long.length * 1.2)}`);
  });

  test('edit・omit が効く（行の字を直す・線を消す）', () => {
    const out = run({ edit: { 'e.かたまり.3': { text: '本文（500 字まで）' } }, omit: ['e.かたまり-ベクトル'] });
    assert.equal(byId(out.nodes)['e.かたまり'].lines[2].text, '本文（500 字まで）');
    assert.equal(byId(out.edges)['e.かたまり-ベクトル'], undefined);
    assert.ok(byId(out.nodes)['e.ベクトル'], '線を消しても表は残る');
  });

  test('id を書くと、名前の代わりに使う（空白を含む名前）', () => {
    const ents = [{ name: 'API キー', id: 'key', columns: ['id'] }, { name: '利用者', columns: ['id'] }];
    const out = run({ entities: ents, relations: [{ from: 'key', to: '利用者', card: 'N:1' }] });
    assert.equal(byId(out.nodes)['e.key'].label, 'API キー');
    assert.ok(byId(out.edges)['e.key-利用者'], '線の名前はデータの書いた順');
  });
});

describe('erd: 線の端の記号と向き', () => {
  test('card の 1 は短い縦線（one）、N・M はカラスの足（many）。矢印なし', () => {
    const cases = { '1:N': ['one', 'many'], '1:1': ['one', 'one'], 'N:M': ['many', 'many'] };
    Object.entries(cases).forEach(([card, ends]) => {
      const e = run({ relations: [{ from: '取込み元', to: 'かたまり', card }] }).edges[0];
      assert.deepEqual([e.fromEnd, e.toEnd], ends, card);
      assert.equal(e.arrow, 'none');
    });
  });

  test('線は 1 の側の表から伸びる（N:1 は to の表から。名前はデータの書いた順のまま）', () => {
    const e = run({ relations: [{ from: 'かたまり', to: '取込み元', card: 'N:1' }] }).edges[0];
    assert.equal(e.id, 'e.かたまり-取込み元');
    assert.deepEqual([e.from, e.to, e.fromEnd, e.toEnd], ['e.取込み元', 'e.かたまり', 'one', 'many']);
  });

  test('端の記号は表の辺（厚みのある右・下の辺は厚みの外）に着く', () => {
    const out = run({}), n = byId(out.nodes);
    const g = geoOf(out, 'e.取込み元-かたまり'), A = n['e.取込み元'], B = n['e.かたまり'];
    assert.equal(g.pts[0].x, A.x + A.w + DEPTH, '右の辺は厚みの外から');
    assert.equal(g.pts[g.pts.length - 1].x, B.x, '左の辺はそのまま');
    const v = geoOf(out, 'e.かたまり-ベクトル');
    assert.equal(v.pts[0].y, n['e.かたまり'].y + n['e.かたまり'].h + DEPTH, '下の辺は厚みの外から');
    assert.equal(v.pts[v.pts.length - 1].y, n['e.ベクトル'].y);
    assert.ok(g.endFrom && g.endTo, '端の記号の形がある');
  });
});

describe('erd: 線の通し方', () => {
  test('隣の表は真っすぐ（横・縦）で、線の長さは端の記号の分（両端 40px）以上', () => {
    const out = run({});
    ['e.取込み元-かたまり', 'e.かたまり-つながり', 'e.かたまり-ベクトル'].forEach(id => {
      const pts = geoOf(out, id).pts;
      assert.equal(pts.length, 2, `${id} は真っすぐ`);
      assert.ok(isAxis(pts), `${id} が斜め`);
      assert.ok(segLens(pts)[0] >= 2 * END, `${id} が短い（${Math.round(segLens(pts)[0])}px）`);
    });
    assertLinesClear(out);
  });

  test('違う段・違う列は Z の折れ線（縦→段のあいだで横→縦）。両端のまっすぐな所が 40px 以上', () => {
    const out = run({ relations: [...RELATIONS, { from: '取込み元', to: 'ベクトル', card: '1:N' }] });
    const pts = corners(geoOf(out, 'e.取込み元-ベクトル').pts), n = byId(out.nodes);
    assert.equal(pts.length, 4);
    assert.ok(isAxis(pts), '直角の折れ線でない');
    assert.equal(pts[1].y, pts[2].y, '真ん中の区間が横');
    const L = segLens(pts);
    assert.ok(L[0] >= END && L[2] >= END, `端のまっすぐな所 ${L.map(Math.round).join('・')}`);
    const rowBottom = Math.max(...['e.取込み元', 'e.かたまり', 'e.つながり'].map(id => n[id].y + n[id].h)) + DEPTH;
    assert.ok(pts[1].y > rowBottom && pts[1].y < n['e.ベクトル'].y, '横の区間が段のあいだ');
    assertLinesClear(out);
  });

  test('下の段の 1 の側から上の段へ（N:1）も Z。上の辺から出る', () => {
    const out = runFull({ relations: [{ from: '注文', to: '住所', card: 'N:1' }] });
    const e = out.edges[0], pts = corners(geoOf(out, e.id).pts);
    assert.deepEqual([e.from, e.fromSide, e.toSide], ['e.住所', 't', 'b']);
    assert.ok(isAxis(pts) && pts.length === 4);
    assertLinesClear(out);
  });

  test('同じ段の飛び越し（あいだに表がある）はコの字（段のあいだを通る）。あいだに表が無ければ真っすぐ', () => {
    const out = runFull({});
    const top = corners(geoOf(out, 'e.利用者-商品').pts), low = corners(geoOf(out, 'e.住所-在庫').pts), n = byId(out.nodes);
    [top, low].forEach(pts => { assert.equal(pts.length, 4); assert.ok(isAxis(pts)); assert.equal(pts[1].y, pts[2].y); });
    assert.ok(top[1].y > n['e.注文'].y + n['e.注文'].h + DEPTH, '上の段のコの字は表の下を通る');
    assert.ok(low[1].y < n['e.明細'].y, '下の段のコの字は表の上を通る');
    [top, low].forEach(pts => segLens(pts).filter((_, i) => i !== 1).forEach(l => assert.ok(l >= END, `端のまっすぐな所 ${Math.round(l)}px`)));
    const apart = run({ entities: [ENTITIES[0], { ...ENTITIES[2], pos: 'r1c3' }], relations: [{ from: '取込み元', to: 'つながり' }] });
    assert.equal(geoOf(apart, 'e.取込み元-つながり').pts.length, 2, 'あいだが空なら真っすぐ');
  });

  test('表 6・関係 7 で、線が表と札を横切らない。同じすき間を通る線は 24px 以上離れ、段のあいだは「通る本数×24＋80」以上', () => {
    const out = runFull({});
    assertLinesClear(out);
    const lanes = out.edges.map(e => corners(geoOf(out, e.id).pts)).filter(p => p.length === 4).map(p => p[1].y).sort((a, b) => a - b);
    assert.equal(lanes.length, 3);
    lanes.slice(1).forEach((y, i) => assert.ok(y - lanes[i] >= LANE, `横の区間が近い（${lanes.join('・')}）`));
    const n = byId(out.nodes), gap = n['e.住所'].y - Math.max(...['e.利用者', 'e.注文', 'e.商品'].map(id => n[id].y + n[id].h));
    assert.ok(gap >= 3 * LANE + 80, `段のあいだ ${gap}px`);
    out.edges.forEach(e => assert.ok(isAxis(geoOf(out, e.id).pts), `${e.id} が斜め`));
  });

  test('1 つの辺に何本もつく線は、つなぐ所が 40px 以上離れ、辺の端から 16px 以上内側', () => {
    const out = runFull({}), n = byId(out.nodes), at = {};
    out.edges.forEach(e => {
      const pts = geoOf(out, e.id).pts;
      [[e.from, e.fromSide, pts[0]], [e.to, e.toSide, pts[pts.length - 1]]].forEach(([t, side, p]) => {
        if (side !== 'b' && side !== 't') return;
        (at[`${t}:${side}`] = at[`${t}:${side}`] || []).push(p.x);
        assert.ok(p.x >= n[t].x + 16 && p.x <= n[t].x + n[t].w - 16, `${e.id} が ${t} の辺の端に近い`);
      });
    });
    Object.entries(at).forEach(([k, xs]) => xs.sort((a, b) => a - b).slice(1).forEach((x, i) => assert.ok(x - xs[i] >= PORT_MIN, `${k} のつなぐ所が近い（${xs.join('・')}）`)));
  });

  test('札「追加」のある下の段の表では、上の辺につなぐ線が札を避ける', () => {
    const out = runFull({ entities: FULL_E.map((e, i) => (i === 4 ? { ...e, change: 'new' } : e)) });
    const n = byId(out.nodes), t = n['e.明細'], tagW = META.textUnits('追加') * 24 + 42;
    const tag = t.tagPos === 'left' ? { x: t.x + 24, w: tagW } : { x: t.x + t.w - 24 - tagW, w: tagW };
    out.edges.filter(e => e.to === 'e.明細' || e.from === 'e.明細').forEach(e => {
      const pts = geoOf(out, e.id).pts, p = e.to === 'e.明細' ? pts[pts.length - 1] : pts[0];
      if (Math.abs(p.y - t.y) > 1) return;
      assert.ok(p.x + 16 + 8 <= tag.x || p.x - 16 - 8 >= tag.x + tag.w, `${e.id} の端（x ${p.x}）が札（${tag.x}〜${tag.x + tag.w}）にかかる`);
    });
    assertLinesClear(out);
  });

  // 名前は帯の左に寄せるので、札を左に置くと名前にかかる（6 表の試し描きで「明細」が札に隠れた）
  test('枠の札はいつも右で、帯の名前にかからない（線のつなぐ所のほうを左へ寄せる）', () => {
    const out = runFull({ entities: FULL_E.map((e, i) => (i === 4 ? { ...e, change: 'new' } : e)) });
    const t = byId(out.nodes)['e.明細'], tagW = META.textUnits('追加') * 24 + 42;
    assert.equal(t.tagPos, 'right');
    assert.ok(t.x + t.w - 24 - tagW >= t.x + 20 + META.textUnits('明細') * 28 + 8, '札が名前にかかる');
  });

  // 上の段の表の下から下りる線と、下の段の表の上に入る線が同じ x だと、2 本の縦の区間が 1 本の線に見える（6 表の試し描きで
  // 利用者のコの字と住所のコの字が x 362 にそろい、利用者から住所への線に見えた）
  test('同じ列の、上の表の下の辺と下の表の上の辺のつなぐ所（縦の線のほか）は 40px 以上ずれる', () => {
    const out = runFull({}), n = byId(out.nodes), at = { b: {}, t: {} };
    out.edges.forEach(e => {
      const pts = geoOf(out, e.id).pts, v = n[e.from].x === n[e.to].x;
      [[e.from, e.fromSide, pts[0]], [e.to, e.toSide, pts[pts.length - 1]]].forEach(([t, side, p]) => {
        if (v || (side !== 'b' && side !== 't')) return;
        (at[side][n[t].x] = at[side][n[t].x] || []).push(Math.round(p.x));
      });
    });
    Object.entries(at.t).forEach(([col, xs]) => xs.forEach(x => (at.b[col] || []).forEach(y =>
      assert.ok(Math.abs(x - y) >= PORT_MIN, `列 ${col}: 上の表の下 ${y} と下の表の上 ${x} が近い`))));
  });
});

describe('erd: 関係の名前（線の横の字）', () => {
  const labelOf = (out, id) => edgeGeometries(E, out).find(g => g.e.id === id).label;
  test('横の線は線の上（26px 離す）。札は両端の表から 8px 以上', () => {
    const out = run({ relations: RELATIONS.map((r, i) => (i === 0 ? { ...r, label: '持つ' } : r)) });
    const e = byId(out.edges)['e.取込み元-かたまり'], n = byId(out.nodes);
    assert.equal(e.label, '持つ');
    assert.equal(e.labelPos, 'above');
    const lb = labelOf(out, e.id), y = geoOf(out, e.id).pts[0].y;
    assert.ok(Math.abs(lb.y + lb.h - (y - SIDE_OFF)) < 0.5, '線の 26px 上');
    ['e.取込み元', 'e.かたまり'].forEach(id => assert.ok(gapOf(lb, outline(n[id], DEPTH)) >= 8, `札と ${id} が近い`));
    assertLinesClear(out);
  });

  test('縦の線は線の右か左', () => {
    const out = run({ relations: RELATIONS.map((r, i) => (i === 2 ? { ...r, label: '埋め込み' } : r)) });
    assert.ok(['right', 'left'].includes(byId(out.edges)['e.かたまり-ベクトル'].labelPos));
    assertLinesClear(out);
  });

  test('折れ線は横の区間（labelSeg）の上か下', () => {
    const out = runFull({});
    ['e.商品-明細', 'e.利用者-商品'].forEach(id => {
      const e = byId(out.edges)[id], pts = geoOf(out, id).pts;
      assert.ok(['above', 'below'].includes(e.labelPos), `${id}: ${e.labelPos}`);
      assert.equal(pts[e.labelSeg].y, pts[e.labelSeg + 1].y, `${id} の札が横の区間に無い`);
    });
  });

  test('札を置く場所が無いときは止まる（名前・直し方を書く）', () => {
    const long = '関係の名前がとても長くて線の横に入りきらない';
    assertFigureError(() => run({ area: [100, 270, 1300, 600], relations: RELATIONS.map((r, i) => (i === 0 ? { ...r, label: long } : r)) }),
      [SCENE_FILE, '図 e', '置き場所に入らない']);
  });
});

describe('erd: データの間違い', () => {
  const many = (n, cols) => Array.from({ length: n }, (_, i) => ({ name: `表${i + 1}`, columns: cols || ['id'] }));
  test('表が多すぎる（6 個まで）・列が多すぎる（6 個まで）・関係が多すぎる（7 本まで）', () => {
    assertFigureError(() => run({ entities: many(7), relations: [] }), [SCENE_FILE, '図 e', 'entities は 6 個まで', '7 個']);
    assertFigureError(() => run({ entities: [{ name: 'A', columns: ['1', '2', '3', '4', '5', '6', '7'] }], relations: [] }), [SCENE_FILE, '図 e', 'columns は 6 個まで', '7 個']);
    const rel = Array.from({ length: 8 }, () => ({ from: '表1', to: '表2' }));
    assertFigureError(() => run({ entities: many(2), relations: rel }), [SCENE_FILE, '図 e', 'relations は 7 本まで', '8 本']);
  });
  test('entities・name が無い、名前が重なる、知らない項目、change の値', () => {
    assertFigureError(() => run({ entities: [] }), [SCENE_FILE, '図 e', 'entities']);
    assertFigureError(() => run({ entities: [{ columns: ['id'] }], relations: [] }), [SCENE_FILE, '図 e', 'entities[0]', 'name']);
    assertFigureError(() => run({ entities: [{ name: 'A' }, { name: 'A' }], relations: [] }), [SCENE_FILE, '図 e', '「A」が重なる']);
    assertFigureError(() => run({ entities: [{ name: 'A', color: 'x' }], relations: [] }), [SCENE_FILE, '図 e', 'entities[0]', '知らない項目「color」']);
    assertFigureError(() => run({ entities: [{ name: 'A', columns: [{ name: 'id', key: 'UK' }] }], relations: [] }), [SCENE_FILE, '図 e', 'key', 'PK']);
    assertFigureError(() => run({ entities: [{ name: 'A', change: 'added' }], relations: [] }), [SCENE_FILE, '図 e', 'entities[0].change', "'new'", "'changed'"]);
  });
  // 辞書（CHANGES・KEY_TONE）を普通のオブジェクトで引いていたので、元（prototype）の名前 constructor・toString が通った（2026-12-10 のレビュー）
  test('change・key に constructor・toString などの元の名前を書いても通さない', () => {
    for (const v of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
      assertFigureError(() => run({ entities: [{ name: 'A', change: v }], relations: [] }), [SCENE_FILE, '図 e', 'entities[0].change', `「${v}」`]);
      assertFigureError(() => run({ entities: [{ name: 'A', columns: [{ name: 'id', key: v }] }], relations: [] }), [SCENE_FILE, '図 e', 'entities[0].columns[0].key', `「${v}」`]);
    }
  });
  test('空白を含む名前は id が要る', () => {
    assertFigureError(() => run({ entities: [{ name: 'API キー' }], relations: [] }), [SCENE_FILE, '図 e', '「API キー」', 'id']);
  });
  test('pos の書き方・重なり', () => {
    assertFigureError(() => run({ entities: [{ name: 'A', pos: 'r3c1' }], relations: [] }), [SCENE_FILE, '図 e', 'pos', 'r1c1〜r2c3']);
    assertFigureError(() => run({ entities: [{ name: 'A', pos: 'r1c2' }, { name: 'B', pos: 'r1c2' }], relations: [] }), [SCENE_FILE, '図 e', 'r1c2', '重なる']);
  });
  test('関係: 無い表・同じ表・card の書き方・同じ組が 2 本', () => {
    assertFigureError(() => run({ relations: [{ from: '取込み元', to: 'X' }] }), [SCENE_FILE, '図 e', 'relations[0]', '「X」', '取込み元']);
    assertFigureError(() => run({ relations: [{ from: 'かたまり', to: 'かたまり' }] }), [SCENE_FILE, '図 e', 'relations[0]', '同じ表']);
    assertFigureError(() => run({ relations: [{ from: '取込み元', to: 'かたまり', card: '2:N' }] }), [SCENE_FILE, '図 e', 'card', '1:N']);
    assertFigureError(() => run({ relations: [RELATIONS[0], { from: 'かたまり', to: '取込み元' }] }), [SCENE_FILE, '図 e', 'relations[1]', '2 本']);
  });
  // arch の findNode と同じ: name で書いたのに同じ name の表が 2 つ（id で分けたもの）あるなら、どちらか決められない
  test('関係の from・to を name で書いたとき、同じ name の表が 2 つあると止まる（id で書く）', () => {
    const ents = [{ name: '利用者', id: 'u1', pos: 'r1c1' }, { name: '利用者', id: 'u2', pos: 'r2c1' }, { name: '注文', pos: 'r1c2' }];
    assertFigureError(() => run({ entities: ents, relations: [{ from: '利用者', to: '注文' }] }), [SCENE_FILE, '図 e', 'relations[0]', '表「利用者」が 2 つある', 'id で書く']);
    const out = run({ entities: ents, relations: [{ from: 'u2', to: 'u1' }, { from: 'u1', to: '注文' }] });
    assert.deepEqual(out.edges.map(e => e.id).sort(), ['e.u1-注文', 'e.u2-u1']);
  });
  // 線の名前は <from>-<to>。表の名前に - があると、別の線や表が同じ名前になる（a→b-c と a-b→c は「a-b-c」）
  test('線の名前（<from>-<to>）が、ほかの線・表の名前と同じになるなら止まる（名前に - を使わない）', () => {
    const ents = [{ name: 'a', pos: 'r1c1' }, { name: 'a-b', pos: 'r2c1' }, { name: 'b-c', pos: 'r1c2' }, { name: 'c', pos: 'r2c2' }];
    const err = assertFigureError(() => run({ entities: ents, relations: [{ from: 'a', to: 'b-c' }, { from: 'a-b', to: 'c' }] }),
      [SCENE_FILE, '図 e', 'relations[1]', '「a-b-c」', 'a と b-c の線', '- を使わない']);
    assert.ok(!err.message.includes('型の layout'), err.message);
    assertFigureError(() => run({ entities: [{ name: 'a' }, { name: 'b' }, { name: 'a-b', pos: 'r2c1' }], relations: [{ from: 'a', to: 'b' }] }),
      [SCENE_FILE, '図 e', 'relations[0]', '「a-b」', '表 a-b', '- を使わない']);
  });
  test('置き場所に入らない（幅・高さ）', () => {
    assertFigureError(() => run({ area: [100, 270, 800, 600] }), [SCENE_FILE, '図 e', '置き場所に入らない', '幅']);
    assertFigureError(() => run({ area: [100, 270, 1700, 360] }), [SCENE_FILE, '図 e', '置き場所に入らない', '高さ']);
  });
});

describe('erd: 決まった動き', () => {
  const stepOf = (macro, extra, full) => (full ? expandOne(META, { ...FULL, ...(extra || {}) }, { steps: [{ caption: '一', motion: [macro] }] })
    : run(extra || {}, { steps: [{ caption: '一', motion: [macro] }] })).steps[0];
  const atOf = (s, id, kind) => s.motion.find(m => m.on === id && (!kind || m.do === kind)).at;

  test('reveal: 表が 1 つずつ出て行が上から → 線が伸びる → N の側の表に波紋（1:1 は波紋なし）', () => {
    const s = stepOf({ do: 'reveal', on: 'e', at: 0.2 });
    assert.equal(atOf(s, 'e.取込み元', 'pop'), 0.2);
    for (let i = 1; i < TABLES.length; i++) assert.ok(atOf(s, TABLES[i], 'pop') > atOf(s, TABLES[i - 1], 'pop'), `${TABLES[i]} が前の表より先に出る`);
    assert.ok(atOf(s, 'e.かたまり.2', 'pop') > atOf(s, 'e.かたまり.1', 'pop'));
    const lastTable = Math.max(...TABLES.map(t => atOf(s, t, 'pop')));
    ['e.取込み元-かたまり', 'e.かたまり-つながり', 'e.かたまり-ベクトル'].forEach(id => {
      assert.ok(atOf(s, id, 'grow') > lastTable, `線 ${id} が表を全部出す前に伸びる`);
      assert.equal(s.set[id], 'plain');
    });
    assert.ok(atOf(s, 'e.かたまり', 'ripple') > atOf(s, 'e.取込み元-かたまり', 'grow'), 'N の側（かたまり）に波紋');
    assert.ok(!s.motion.some(m => m.do === 'ripple' && m.on === 'e.ベクトル'), '1:1 では波紋を出さない');
    assert.ok(!s.motion.some(m => /\.(from|to)$/.test(m.on)), '「1」「N」の札の pop が残っている');
    s.motion.forEach(m => assert.ok(META.MOTIONS.includes(m.do)));
  });

  test('reveal: N:1 の線は 1 の側（to の表）から伸び、波紋は N の側（from の表）', () => {
    const s = stepOf({ do: 'reveal', on: 'e', part: 'relations' }, null, true);
    const out = runFull({});
    assert.equal(byId(out.edges)['e.住所-在庫'].from, 'e.在庫');
    assert.ok(s.motion.some(m => m.do === 'ripple' && m.on === 'e.住所'));
  });

  test('reveal の part: tables は表と行だけ、relations は線と波紋だけ。only で線だけを出せる', () => {
    const t = stepOf({ do: 'reveal', on: 'e', part: 'tables' });
    assert.ok(t.motion.every(m => m.do === 'pop' && !m.on.includes('-')), '表だけのはずが線がある');
    const r = stepOf({ do: 'reveal', on: 'e', part: 'relations' });
    assert.ok(r.motion.every(m => m.on.includes('-') || m.do === 'ripple'), '線だけのはずが表の pop がある');
    assert.equal(r.motion.find(m => m.do === 'grow').at, 0);
    assertFigureError(() => stepOf({ do: 'reveal', on: 'e', part: 'rows' }), [SCENE_FILE, '図 e', 'part', 'tables', 'relations']);
    const s = stepOf({ do: 'reveal', on: 'e', part: 'relations', only: ['e.取込み元-かたまり'] });
    assert.deepEqual(s.motion.filter(m => m.do === 'grow').map(m => m.on), ['e.取込み元-かたまり']);
  });

  test('trace（from 省略・to: つながり）: 親の表から関係をたどる。通った表は済み、線は強調、行き先は今ここ', () => {
    const s = stepOf({ do: 'trace', on: 'e', to: 'e.つながり' });
    assert.equal(s.set['e.取込み元'], 'done');
    assert.equal(s.set['e.かたまり'], 'done');
    assert.equal(s.set['e.つながり'], 'active');
    assertTracedEdges(s, ['e.取込み元-かたまり', 'e.かたまり-つながり'], { packet: false }); // 札（packet）は流さない
    assert.equal(s.set['e.ベクトル'], undefined);
    assert.ok(s.delay['e.つながり'] > s.delay['e.かたまり'] && s.delay['e.かたまり'] > s.delay['e.取込み元']);
  });

  test('trace の from の既定は親の表（1 の側しか持たない表）。表の並びの最初でなくても', () => {
    const ents = [ENTITIES[1], ENTITIES[2], ENTITIES[0], ENTITIES[3]].map(({ pos, ...e }) => e);
    const s = stepOf({ do: 'trace', on: 'e' }, { entities: ents });
    assert.ok(s.motion.find(m => m.do === 'ripple' && m.on === 'e.取込み元').at <= Math.min(...s.motion.filter(m => m.do === 'ripple').map(m => m.at)));
    assert.equal(s.set['e.取込み元'], 'done');
  });

  test('trace（from: つながり・to 省略）: 線の向きに逆らってもたどり、届く表を全部たどる', () => {
    const s = stepOf({ do: 'trace', on: 'e', from: 'e.つながり' });
    assert.equal(s.set['e.つながり'], 'done');
    assert.equal(s.set['e.かたまり'], 'done');
    assert.equal(s.set['e.取込み元'], 'active');
    assert.equal(s.set['e.ベクトル'], 'active');
    assertFigureError(() => stepOf({ do: 'trace', on: 'e', to: 'e.X' }), [SCENE_FILE, '図 e', 'to', '表の名前']);
    const apart = { entities: [{ name: 'A' }, { name: 'B' }, { name: 'C' }], relations: [{ from: 'A', to: 'B' }] };
    assertFigureError(() => stepOf({ do: 'trace', on: 'e', from: 'e.A', to: 'e.C' }, apart), [SCENE_FILE, '図 e', 'C', 'たどれない']);
  });

  test('build と同じ検証の通る部品だけになる（normalizeScene で秒数が決まる）', () => {
    const raw = { no: 1, title: '見出し', figures: [{ ...ERD }], steps: [
      { caption: '一', motion: [{ do: 'reveal', on: 'e', part: 'tables' }] },
      { caption: '二', motion: [{ do: 'reveal', on: 'e', part: 'relations' }] },
      { caption: '三', motion: [{ do: 'trace', on: 'e', to: 'e.つながり' }] },
    ] };
    const sc = META.normalizeScene(raw, SCENE_FILE);
    sc.steps.forEach(st => st.motion.forEach(m => assert.ok(META.MOTIONS.includes(m.do))));
    assert.ok(sc.dur > 8 && sc.dur < 30, `場面 ${sc.dur} 秒`);
  });
});
