// 型 swimlane（スイムレーン／BPMN）のテスト: レーン＝横の帯（左端に名前）、箱はレーンと列の交わる所。
// 同じプールの中の線はレーンをまたいでも実線（順番の流れ）。点線は別のプールとのやり取り（メッセージフロー）と、データの保管所との線（データの関連付け）。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine, SCENE_FILE } from '../helpers/engine.mjs';
import { expandOne, byId, outline, gapOf, assertInArea, assertNoOverlap, assertFigureError, edgeGeometries, lineCrossings, assertTracedEdges, wideLabelW } from '../helpers/figures.mjs';

const E = engine();
const { META } = E;
const DEPTH = META.DEPTH.on ? META.DEPTH.size : 0;
const GAP = META.MARGIN.gap;
const LANES = ['エンジニア', 'AI', 'Claude Code'];
const NODES = [
  { id: 'q', type: 'start', label: '質問する', lane: 'エンジニア', col: 1 },
  { id: 'think', label: '考える', sub: '何を探すか', lane: 'AI', col: 2 },
  { id: 'search', label: '探す', sub: '道具を使う', lane: 'Claude Code', col: 3 },
  { id: 'ok', type: 'decision', label: '足りた？', lane: 'AI', col: 4 },
  { id: 'answer', label: '答える', lane: 'AI', col: 5 },
  { id: 'read', type: 'end', label: '答えを読む', lane: 'エンジニア', col: 6 },
];
const EDGES = [
  { from: 'q', to: 'think' }, { from: 'think', to: 'search' }, { from: 'search', to: 'ok' },
  { from: 'ok', to: 'think', label: 'いいえ', route: 'above' }, { from: 'ok', to: 'answer', label: 'はい' }, { from: 'answer', to: 'read' },
];
const LANE = { id: 's', type: 'swimlane', lanes: LANES, nodes: NODES, edges: EDGES };
// 並行のゲートウェイで分かれて合流する形（データの保管所つき）
const PAR = {
  id: 's', type: 'swimlane', lanes: ['受付', '処理'],
  nodes: [
    { id: 'in', type: 'start', lane: '受付', col: 1 },
    { id: 'fork', type: 'parallel', lane: '受付', col: 2 },
    { id: 'mail', label: 'メールを送る', lane: '受付', col: 3 },
    { id: 'save', label: '記録する', lane: '処理', col: 3 },
    { id: 'join', type: 'parallel', lane: '受付', col: 4 },
    { id: 'out', type: 'end', lane: '受付', col: 5 },
    { id: 'db', type: 'store', label: '記録', lane: '処理', col: 5 },
  ],
  edges: [
    { from: 'in', to: 'fork' }, { from: 'fork', to: 'mail' }, { from: 'fork', to: 'save' },
    { from: 'mail', to: 'join' }, { from: 'save', to: 'join' }, { from: 'join', to: 'out' }, { from: 'save', to: 'db' },
  ],
};
// 戻りの線を帯の下側に通す形（route: 'below'）
const LOOP_BELOW = {
  id: 's', type: 'swimlane', lanes: ['人', 'AI'],
  nodes: [{ id: 'a', label: '頼む', lane: 1, col: 1 }, { id: 'b', label: '作る', lane: 2, col: 2 }, { id: 'c', type: 'decision', label: '良い？', lane: 2, col: 3 }, { id: 'd', type: 'end', lane: 2, col: 4 }],
  edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'c', to: 'b', label: 'いいえ', route: 'below' }, { from: 'c', to: 'd', label: 'はい' }],
};
const WIDE = [100, 270, 1500, 600];
const run = (extra, sceneExtra) => expandOne(META, { ...LANE, ...extra }, sceneExtra);
const frames = out => out.nodes.filter(n => n.kind === 'frame' && /\.pool\.\d+$/.test(n.id)); // プールの枠（データの帯 band.N は外す）
const boxes = out => out.nodes.filter(n => n.kind !== 'frame' && n.kind !== 'text');
const texts = out => out.nodes.filter(n => n.kind === 'text' && n.label);         // 字（レーンの名前・丸とひし形の名前）。区切りの線の端の見えない点は外す
// レーン i（1 始まり）の帯の上下: プールの枠の上下と区切りの線（div.n）の高さで区切り、レーンの名前の字を含む区間
function bands(out) {
  const n = byId(out.nodes), divs = out.nodes.filter(x => /\.div\.\d+\.l$/.test(x.id)).map(x => x.y + x.h / 2);
  return texts(out).filter(t => /^s\.lane\.\d+$/.test(t.id)).map(t => {
    const f = frames(out).find(fr => contains(fr, t)), cy = t.y + t.h / 2;
    const ys = [f.y, f.y + f.h].concat(divs.filter(y => y > f.y && y < f.y + f.h)).sort((a, b) => a - b);
    const k = ys.findIndex(y => y > cy);
    return { id: t.id, y0: ys[k - 1], y1: ys[k], frame: f.id };
  }).sort((a, b) => a.y0 - b.y0);
}

// ---------------------------------------------------------------- 線の確かめ（check の「線が … を横切る」と同じ見方を、座標で）
// 線の札: 線に乗る丸札は engine.css の .elabel に英大文字の分の余裕を足す。線の横の札（labelPos）は .elabel.side（字＋縁取り 8px）に同じ余裕
// 横の札の大きさは engine の lib.js の SIDE_LABEL から読む（字の大きさを変えたときに、型の見積もりと一緒にテストの見方も変わる）
const SIDE = E.EP.lib.SIDE_LABEL;
const labelW = (s, e) => (E.EP.lib.isSideLabel(e) ? Math.ceil(META.textUnits(s) * SIDE.size + SIDE.pad + 2) : wideLabelW(META)(s));
const labelRects = out => edgeGeometries(E, out, { labelW }).filter(g => g.label).map(g => ({ id: g.e.id, r: g.label }));
const crossings = out => lineCrossings(E, out, { labelW, skip: n => n.kind === 'frame' }); // プールの枠・データの帯は線が通ってよい
const contains = (a, b) => b.x >= a.x - 1 && b.y >= a.y - 1 && b.x + b.w <= a.x + a.w + 1 && b.y + b.h <= a.y + a.h + 1;
// レーンの区切りの線（div.n）: 両端の見えない点のあいだの横の線（y と x の範囲）
const dividers = out => out.nodes.filter(x => /\.div\.\d+\.l$/.test(x.id)).map(l => {
  const r = byId(out.nodes)[l.id.replace(/\.l$/, '.r')];
  return { id: l.id.replace(/\.l$/, ''), x: l.x, y: l.y, w: r.x + r.w - l.x, h: 1 };
});
// 線の札は箱から 8px 以上、名前の字と重ならず、レーンの帯の線（プールの枠と区切りの線）にかからない（帯の中か外。区切りの線からは 8px 以上）
function labelProblems(out) {
  const bad = [];
  labelRects(out).forEach(l => {
    boxes(out).forEach(n => { if (gapOf(l.r, outline(n, DEPTH)) < META.MARGIN.badge) bad.push(`札 ${l.id} と ${n.id}`); });
    texts(out).forEach(n => { if (gapOf(l.r, n) < 0) bad.push(`札 ${l.id} と字 ${n.id}`); });
    frames(out).forEach(f => { if (gapOf(l.r, f) < 0 && !contains(f, l.r)) bad.push(`札 ${l.id} が帯 ${f.id} の線にかかる`); });
    dividers(out).forEach(d => { if (gapOf(l.r, d) < META.MARGIN.badge) bad.push(`札 ${l.id} が区切りの線 ${d.id} にかかる（${gapOf(l.r, d).toFixed(1)}px）`); });
    bandFrames(out).forEach(f => { if (gapOf(l.r, f) < 0 && !contains(f, l.r)) bad.push(`札 ${l.id} がデータの帯 ${f.id} の線にかかる`); });
    tagRects(out).forEach(t => { if (gapOf(l.r, t.r) < META.MARGIN.badge) bad.push(`札 ${l.id} と ${t.id} の枠の札`); });
  });
  return bad;
}
// データの帯（dataLane。灰の薄い塗りの frame）と、「変わる」の札の四角（engine.css の .nd .tag: 高さ 46・上へ 23 はみ出す・字 24px＋左右 18＋縁 3。tagPos right は右から 24px）
const bandFrames = out => out.nodes.filter(n => n.kind === 'frame' && /\.band\.\d+$/.test(n.id));
const TAG = { h: 46, up: 23, size: 24, pad: 42, right: 24 };
const tagW = t => Math.ceil(META.textUnits(t) * TAG.size + TAG.pad);
const tagRects = out => out.nodes.filter(n => n.tag).map(n => ({ id: n.id, r: { x: n.x + n.w - TAG.right - tagW(n.tag), y: n.y - TAG.up, w: tagW(n.tag), h: TAG.h } }));
// 線の札の四角が、自分の線を切らない（線の点が札の四角〈縁 2px を除く〉に入らない）
function labelCutsOwnLine(out) {
  return edgeGeometries(E, out, { labelW }).filter(g => g.label).filter(({ geo, label: r }) => {
    const pts = geo.pts;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], k = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 2));
      for (let j = 0; j <= k; j++) {
        const x = a.x + (b.x - a.x) * j / k, y = a.y + (b.y - a.y) * j / k;
        if (x > r.x + 2 && x < r.x + r.w - 2 && y > r.y + 2 && y < r.y + r.h - 2) return true;
      }
    }
    return false;
  }).map(g => g.e.id);
}
// ひし形から同じ列で隣のレーンへ札のある線を引く形（BPMN でいちばんよくある形。線の真ん中が区切りの線の上に来やすい）
const DOWN_GATE = {
  id: 's', type: 'swimlane', lanes: ['受付', 'AI'],
  nodes: [{ id: 'st', type: 'start', lane: 1, col: 1 }, { id: 'ok', type: 'decision', label: '足りた？', lane: 1, col: 2 },
    { id: 'a', label: '答える', lane: 2, col: 2 }, { id: 'b', label: '聞き直す', lane: 1, col: 3 }],
  edges: [{ from: 'st', to: 'ok' }, { from: 'ok', to: 'a', label: 'はい' }, { from: 'ok', to: 'b', label: 'いいえ' }],
};

describe('swimlane: 並べ方', () => {
  // 名前の列の縦線（pool.n.head）は無い（元の tech の絵に無い。名前の列の幅は空けたまま）
  test('名前が決まる（pool.n・lane.n・箱の id・丸とひし形の <id>.name、線 <from>-<to>・区切り div.n）', () => {
    const out = run({});
    assert.deepEqual(out.nodes.map(n => n.id).sort(), [
      's.answer', 's.div.1.l', 's.div.1.r', 's.div.2.l', 's.div.2.r', 's.lane.1', 's.lane.2', 's.lane.3',
      's.ok', 's.ok.name', 's.pool.1', 's.q', 's.q.name', 's.read', 's.read.name', 's.search', 's.think',
    ]);
    assert.deepEqual(out.edges.map(e => e.id).sort(), [
      's.answer-read', 's.div.1', 's.div.2', 's.ok-answer', 's.ok-think', 's.q-think', 's.search-ok', 's.think-search',
    ]);
  });

  test('既定の置き場所と、決めた置き場所に収まる（厚みを含む）', () => {
    assertInArea(run({}).nodes, META.FIGURE_AREA, DEPTH);
    const area = WIDE;
    assertInArea(run({ area }).nodes, area, DEPTH);
    assertInArea(expandOne(META, { ...PAR, area: [300, 300, 1300, 500] }).nodes, [300, 300, 1300, 500], DEPTH);
  });

  test('箱どうしが重ならない（24px 以上）。プールの枠どうしも離れ、箱と字は枠・区切りの線から 16px 以上', () => {
    [run({}), run({ area: WIDE }), expandOne(META, PAR)].forEach(out => {
      assertNoOverlap(boxes(out), GAP, DEPTH);
      assertNoOverlap(frames(out), GAP, 0);
      const B = bands(out);
      boxes(out).concat(texts(out)).forEach(n => {
        const o = outline(n, DEPTH), f = frames(out).filter(fr => contains(fr, o));
        assert.equal(f.length, 1, `${n.id} がどれか 1 つのプールに入らない`);
        const ins = Math.min(o.x - f[0].x, o.y - f[0].y, f[0].x + f[0].w - (o.x + o.w), f[0].y + f[0].h - (o.y + o.h));
        assert.ok(ins >= META.MARGIN.inset - 1e-6, `${n.id} と枠 ${f[0].id} の内側の線が ${ins}px`);
        const b = B.find(x => o.y >= x.y0 && o.y < x.y1);
        assert.ok(b && o.y - b.y0 >= META.MARGIN.inset - 1e-6 && b.y1 - (o.y + o.h) >= META.MARGIN.inset - 1e-6, `${n.id} が帯の中で区切りの線に近い`);
      });
      // 名前の字は、ほかの箱・字と 24px、自分の丸・ひし形と 8px 以上
      texts(out).forEach(t => boxes(out).concat(texts(out)).forEach(n => {
        if (n === t) return;
        const own = t.id === `${n.id}.name`;
        assert.ok(gapOf(t, outline(n, DEPTH)) >= (own ? 8 : GAP) - 1e-6, `${t.id} と ${n.id} が近い`);
      }));
    });
  });

  test('レーンは 1 つの枠の中の上から順の横の帯で、名前は左端の見出し。箱は自分のレーンの帯の中、列は左から順', () => {
    const out = run({}), n = byId(out.nodes), e = byId(out.edges), B = bands(out);
    assert.equal(frames(out).length, 1);
    assert.deepEqual(B.map(b => b.id), ['s.lane.1', 's.lane.2', 's.lane.3']);
    for (let i = 1; i <= 3; i++) {
      const t = n[`s.lane.${i}`];
      assert.equal(t.label, LANES[i - 1]);
      assert.ok(t.x + t.w < n['s.q'].x, '名前・箱の順に並ばない');
      if (i > 1) assert.equal(B[i - 1].y0, B[i - 2].y1, '帯が区切りの線をはさんで隣り合わない');
    }
    ['s.div.1', 's.div.2'].forEach(id => { assert.equal(e[id].arrow, 'none'); assert.ok(!e[id].dotted); });
    const cy = id => n[id].y + n[id].h / 2;
    const inLane = (id, i) => cy(id) > B[i - 1].y0 && cy(id) < B[i - 1].y1;
    [['s.q', 1], ['s.think', 2], ['s.search', 3], ['s.ok', 2], ['s.answer', 2], ['s.read', 1]].forEach(([id, i]) => assert.ok(inLane(id, i), `${id} がレーン ${i} にない`));
    assert.equal(cy('s.think'), cy('s.ok'), '同じレーンの箱の高さの真ん中がそろわない');
    const cx = id => n[id].x + n[id].w / 2;
    ['s.q', 's.think', 's.search', 's.ok', 's.answer', 's.read'].reduce((a, b) => { assert.ok(cx(b) > cx(a), `${b} が ${a} の右にない`); return b; });
  });

  test('BPMN の記号: 開始＝細い丸・終了＝太い丸・排他＝ひし形に ✕・並行＝ひし形に ＋・保管所＝円柱・タスク＝角丸の箱', () => {
    const n = byId(run({}).nodes), p = byId(expandOne(META, PAR).nodes);
    assert.equal(n['s.q'].shape, 'circle');
    assert.ok(!n['s.q'].thick);
    assert.equal(n['s.q'].w, n['s.q'].h);
    assert.equal(n['s.read'].shape, 'circle');
    assert.equal(n['s.read'].thick, true);
    assert.equal(n['s.ok'].shape, 'diamond');
    assert.equal(n['s.ok'].label, '✕');
    assert.equal(n['s.ok.name'].label, '足りた？');
    assert.equal(p['s.fork'].label, '＋');
    assert.equal(p['s.db'].shape, 'cylinder');
    assert.equal(n['s.think'].shape, undefined);
    assert.equal(n['s.think'].kind, 'box');
    assert.equal(n['s.q.name'].label, '質問する');
  });

  // 元の試し 01（trial-types/01.png）の「申込記録」と slidegen の swimShape: type 'data' は左右が開いた長方形（上下 2 本の線だけ。円柱にしない）。
  // 'store'（BPMN のデータの保管所）は円柱のまま。どちらも保管所の線（点線の関連付け）・changed・sub は同じに扱う
  test('type data は左右が開いた長方形（仕切りなし）、store は円柱', () => {
    const nodes = PAR.nodes.map(x => (x.id === 'db' ? { ...x, type: 'data' } : x));
    const out = expandOne(META, { ...PAR, nodes }), d = byId(out.nodes)['s.db'], base = byId(expandOne(META, PAR).edges);
    assert.equal(d.shape, 'open');
    assert.equal(d.head, undefined);
    assert.equal(d.label, '記録');
    // 保管所とつなぐ線は、store と同じ点線（データの関連付け）
    out.edges.filter(e => e.from === 's.db' || e.to === 's.db').forEach(e => assert.equal(e.dotted, base[e.id].dotted));
  });

  // BPMN 2.0: 作業とデータの保管所をつなぐ線はデータの関連付け（data association）で点線（矢印はそのまま）。順番の流れではないので trace は通らない
  test('線: データの保管所（円柱）への線・保管所からの線は点線（データの関連付け）。矢印はそのまま', () => {
    const e = byId(expandOne(META, PAR).edges);
    assert.equal(e['s.save-db'].dotted, true, '保管所への線が点線でない');
    assert.notEqual(e['s.save-db'].arrow, 'none');
    ['s.in-fork', 's.fork-mail', 's.fork-save', 's.mail-join', 's.save-join', 's.join-out'].forEach(id => assert.ok(!e[id].dotted, `${id} が点線`));
    const back = byId(expandOne(META, { ...PAR, edges: PAR.edges.slice(0, -1).concat([{ from: 'db', to: 'save' }]) }).edges);
    assert.equal(back['s.db-save'].dotted, true, '保管所からの線が点線でない');
  });

  // 空いた列を飛ばす札つきの横の線: 札が両端の箱から 8px 以上離れる（隣の列への線と同じ。狭い area で、以前は 3px まで近づいた）
  test('列を飛ばす札つきの横の線も、札が両端の箱から 8px 以上離れる（入らなければ札の字を含むエラー）', () => {
    const fig = (label, area) => ({ id: 's', type: 'swimlane', area, lanes: ['A', 'B'],
      nodes: [{ id: 's', label: '受ける', lane: 'A', col: 1 }, { id: 'g', type: 'parallel', lane: 'B', col: 2 }, { id: 'y', label: '返す', lane: 'A', col: 3 }, { id: 'z', label: '記す', lane: 'B', col: 3 }],
      edges: [{ from: 's', to: 'y', label }, { from: 'g', to: 'z' }] });
    [['タイムアウトしたとき', 730], ['タイムアウトしたときは戻す', 800]].forEach(([label, w]) => {
      const out = expandOne(META, fig(label, [100, 270, w, 600]));
      const g = edgeGeometries(E, out).find(x => x.e.id === 's.s-y'), n = byId(out.nodes);
      ['s.s', 's.y'].forEach(id => assert.ok(gapOf(g.label, outline(n[id], DEPTH)) >= META.MARGIN.badge - 0.5, `${label}: 札と ${id} のすき間 ${gapOf(g.label, outline(n[id], DEPTH)).toFixed(1)}px`));
    });
    // 札は線の横の字（丸札より狭い）なので、入らない幅は 650（丸札のときは 700 でも入らなかった）
    ['タイムアウトしたとき', 'タイムアウトしたときは戻す'].forEach(label => assertFigureError(() => expandOne(META, fig(label, [100, 270, 650, 600])), [SCENE_FILE, '図 s', `札「${label}」`, '近い', 'area を広げる']));
  });

  test('線: 同じプールの中はレーンをまたいでも実線。別のプールとのやり取りは点線（自動）', () => {
    run({}).edges.forEach(e => assert.ok(!e.dotted, `${e.id} が点線`));
    const lanes = ['エンジニア', 'AI', { label: 'GitHub', pool: '外' }];
    const nodes = [{ id: 'a', label: '頼む', lane: 1, col: 1 }, { id: 'b', label: '探す', lane: 2, col: 2 }, { id: 'c', label: '資料', lane: 3, col: 3 }];
    const out = run({ lanes, nodes, edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }] });
    const e = byId(out.edges);
    assert.ok(!e['s.a-b'].dotted, '同じプールの線が点線');
    assert.equal(e['s.b-c'].dotted, true, '別のプールへの線が点線でない');
    const F = frames(out).sort((a, b) => a.y - b.y);
    assert.equal(F.length, 2, '別のプールが別の枠にならない');
    assert.ok(F[1].y - (F[0].y + F[0].h) >= GAP, '別のプールの枠が離れていない');
    assert.deepEqual(bands(out).map(b => b.frame), ['s.pool.1', 's.pool.1', 's.pool.2']);
  });

  test('戻りの線（route: above）は帯の上側、below は下側を通る', () => {
    const out = run({}), n = byId(out.nodes), e = byId(out.edges)['s.ok-think'], B = bands(out);
    assert.equal(e.fromSide, 't');
    assert.equal(e.toSide, 't');
    e.via.forEach(([, y]) => {
      assert.ok(y < n['s.think'].y && y < n['s.ok'].y, '戻りの線が箱より上を通らない');
      assert.ok(y > B[1].y0, '戻りの線が帯の外を通る');
    });
    const below = expandOne(META, LOOP_BELOW);
    const nb = byId(below.nodes), eb = byId(below.edges)['s.c-b'], bb = bands(below);
    assert.equal(eb.fromSide, 'b');
    eb.via.forEach(([, y]) => assert.ok(y > nb['s.b'].y + nb['s.b'].h && y < bb[1].y1));
    assert.ok(nb['s.c.name'].y < nb['s.c'].y, '下から線が出るひし形の名前が上に移らない');
    assert.deepEqual(crossings(below), []);
    assert.deepEqual(labelProblems(below), []);
  });

  test('線が箱・名前・ほかの線の札を横切らない。札は箱から 8px 以上で、帯の線にかからない', () => {
    [run({}), run({ area: WIDE }), expandOne(META, PAR)].forEach(out => {
      assert.deepEqual(crossings(out), []);
      assert.deepEqual(labelProblems(out), []);
    });
  });

  test('札のある線がレーンをまたいでも、札は区切りの線から 8px 以上離れる（同じ列・上り・折れ線・別のプール）', () => {
    const up = { ...DOWN_GATE, nodes: [{ id: 'st', type: 'start', lane: 2, col: 1 }, { id: 'ok', type: 'decision', label: '足りた？', lane: 2, col: 2 },
      { id: 'a', label: '答える', lane: 1, col: 2 }, { id: 'b', label: '聞き直す', lane: 2, col: 3 }] };
    const bend = { ...DOWN_GATE, nodes: DOWN_GATE.nodes.map(n => (n.id === 'a' ? { ...n, col: 3 } : n.id === 'b' ? { ...n, col: 4 } : n)) };
    // 別のプール: ゲートウェイはメッセージフローをつながない（BPMN）ので、別のプールへ出す箱はタスクにする
    const pool = { ...DOWN_GATE, lanes: ['受付', { label: 'AI', pool: '外' }], nodes: DOWN_GATE.nodes.map(n => (n.id === 'ok' ? { ...n, type: 'process' } : n)) };
    const three = { ...DOWN_GATE, lanes: ['受付', 'AI', 'DB'], nodes: DOWN_GATE.nodes.concat([{ id: 'd', label: '記録', lane: 3, col: 2 }]),
      edges: DOWN_GATE.edges.concat([{ from: 'a', to: 'd', label: '書く' }]) };
    [DOWN_GATE, up, bend, pool, three].forEach((fig, i) => [undefined, WIDE, [100, 270, 1300, 600]].forEach(area => {
      const out = expandOne(META, { ...fig, ...(area ? { area } : {}) });
      assert.deepEqual(crossings(out), [], `形 ${i}`);
      assert.deepEqual(labelProblems(out), [], `形 ${i}`);
      assertInArea(out.nodes, area || META.FIGURE_AREA, DEPTH);
    }));
  });

  test('札を区切りの線から離せないほど高さが無いと、札が区切りの線にかかるエラーで止まる', () => {
    assertFigureError(() => expandOne(META, { ...DOWN_GATE, area: [100, 270, 1300, 340] }), [SCENE_FILE, '図 s', 'ok → a', '札「はい」', '区切りの線（div.1）にかかる', 'area を高く']);
  });

  test('並行のゲートウェイ: 分かれる線と合わさる線が別の辺から出入りする（重ならない）', () => {
    const e = byId(expandOne(META, PAR).edges);
    const ends = id => [[e[id].from, e[id].fromSide], [e[id].to, e[id].toSide]];
    const used = ['s.fork-mail', 's.fork-save', 's.mail-join', 's.save-join'].flatMap(ends).map(x => x.join(':'));
    assert.equal(new Set(used).size, used.length, `同じ辺を 2 本が使う: ${used.join(' ')}`);
  });

  test('箱は字（と ✓ の分）より大きい', () => {
    boxes(run({})).filter(n => !n.shape || n.label).forEach(n => {
      const need = META.contentNeed(n, [{ text: n.label, size: n.size }], n.shape !== 'diamond', META.MARGIN, META.textUnits);
      assert.ok(need.w <= n.w + 1 && need.h <= n.h + 1, `${n.id}: 要る ${Math.round(need.w)}×${Math.round(need.h)} / ${n.w}×${n.h}`);
    });
  });

  test('edit・omit が効く（箱を消すと、つながる線も消える）', () => {
    const out = run({ edit: { 's.think': { sub: '直した' } }, omit: ['s.answer'] });
    const n = byId(out.nodes);
    assert.equal(n['s.think'].sub, '直した');
    assert.equal(n['s.answer'], undefined);
    assert.ok(!out.edges.some(e => e.id === 's.ok-answer' || e.id === 's.answer-read'));
  });
});

describe('swimlane: データの間違い', () => {
  const many = k => Array.from({ length: k }, (_, i) => ({ id: `n${i}`, label: `箱 ${i}`, lane: 1 + (i % 2), col: 1 + (i % 8) }));
  test('数が多すぎる（レーン 4・箱 12・線 14 まで）', () => {
    assertFigureError(() => run({ lanes: ['A', 'B', 'C', 'D', 'E'] }), [SCENE_FILE, '図 s', 'lanes は 4 個まで', '5 個']);
    assertFigureError(() => run({ lanes: ['A', 'B'], nodes: many(13), edges: [{ from: 'n0', to: 'n1' }] }), [SCENE_FILE, '図 s', 'nodes は 12 個まで', '13 個']);
    const fifteen = Array.from({ length: 15 }, (_, i) => ({ from: 'q', to: 'think', label: `${i}` }));
    assertFigureError(() => run({ edges: fifteen }), [SCENE_FILE, '図 s', 'edges は 14 本まで', '15 本']);
  });
  test('lanes・nodes・edges が無い・足りない', () => {
    assertFigureError(() => run({ lanes: undefined }), [SCENE_FILE, '図 s', 'lanes']);
    assertFigureError(() => run({ lanes: ['A'] }), [SCENE_FILE, '図 s', 'lanes', '2']);
    assertFigureError(() => run({ nodes: [] }), [SCENE_FILE, '図 s', 'nodes']);
    assertFigureError(() => run({ edges: undefined }), [SCENE_FILE, '図 s', 'edges']);
  });
  test('箱の間違い（id・lane・col・type・同じ所に 2 つ・名前の要る箱）', () => {
    const bad = (i, patch) => NODES.map((x, j) => (j === i ? { ...x, ...patch } : x));
    assertFigureError(() => run({ nodes: bad(1, { id: undefined }) }), [SCENE_FILE, '図 s', 'nodes[1]', 'id']);
    assertFigureError(() => run({ nodes: bad(1, { id: 'q' }) }), [SCENE_FILE, '図 s', 'id「q」が重なる']);
    assertFigureError(() => run({ nodes: bad(1, { lane: '営業' }) }), [SCENE_FILE, '図 s', 'nodes[1]', 'lane「営業」', 'エンジニア・AI・Claude Code']);
    assertFigureError(() => run({ nodes: bad(1, { col: 9 }) }), [SCENE_FILE, '図 s', 'nodes[1]', 'col', '1〜8']);
    assertFigureError(() => run({ nodes: bad(1, { type: 'task2' }) }), [SCENE_FILE, '図 s', 'nodes[1]', 'type「task2」']);
    assertFigureError(() => run({ nodes: bad(4, { lane: 'AI', col: 2 }) }), [SCENE_FILE, '図 s', '同じ所', 'AI', '2 列']);
    assertFigureError(() => run({ nodes: bad(1, { label: undefined }) }), [SCENE_FILE, '図 s', 'nodes[1]', 'label']);
    assertFigureError(() => run({ nodes: bad(1, { color: 'red' }) }), [SCENE_FILE, '図 s', 'nodes[1]', '知らない項目「color」']);
  });
  test('線の間違い（無い箱・同じ線が 2 本・route はレーンの中だけ・点線は自分で書かない）', () => {
    assertFigureError(() => run({ edges: EDGES.concat([{ from: 'q', to: 'zz' }]) }), [SCENE_FILE, '図 s', 'edges[6]', 'zz']);
    assertFigureError(() => run({ edges: EDGES.concat([{ from: 'q', to: 'think' }]) }), [SCENE_FILE, '図 s', 'q → think', '2 本']);
    assertFigureError(() => run({ edges: [{ from: 'think', to: 'search', route: 'above' }] }), [SCENE_FILE, '図 s', 'route', '同じレーン']);
    assertFigureError(() => run({ edges: [{ from: 'q', to: 'think', dashed: true }] }), [SCENE_FILE, '図 s', '点線', 'pool']);
  });
  // BPMN 2.0 の記号の決まり: 開始のイベントへ順番の流れは入らない・終了のイベントから順番の流れは出ない・ゲートウェイはメッセージフローをつながない。
  // 別のプールからのメッセージは開始のイベントへ入れてよい（メッセージの開始）。保管所への点線（データの関連付け）は終了のイベントからも引ける
  test('BPMN の記号の間違い（開始へ入る順番の流れ・終了から出る順番の流れ・ゲートウェイのメッセージフロー）', () => {
    const nodes = [{ id: 'st', type: 'start', lane: 1, col: 2 }, { id: 'en', type: 'end', lane: 1, col: 3 }, { id: 'p', label: '処理', lane: 2, col: 1 }];
    const two = { lanes: ['A', 'B'], nodes };
    assertFigureError(() => run({ ...two, edges: [{ from: 'st', to: 'en' }, { from: 'p', to: 'st' }] }), [SCENE_FILE, '図 s', 'edges[1]', 'p → st', '開始のイベント', '入れられない']);
    assertFigureError(() => run({ ...two, edges: [{ from: 'st', to: 'en' }, { from: 'en', to: 'p' }] }), [SCENE_FILE, '図 s', 'edges[1]', 'en → p', '終了のイベント', '出せない']);
    const pool = { lanes: ['A', { label: '外', pool: '外' }], nodes: [{ id: 'g', type: 'decision', label: '要る？', lane: 1, col: 1 }, { id: 'x', label: '受ける', lane: 2, col: 2 }] };
    assertFigureError(() => run({ ...pool, edges: [{ from: 'g', to: 'x' }] }), [SCENE_FILE, '図 s', 'edges[0]', 'g → x', 'ゲートウェイ', 'メッセージフロー']);
    assertFigureError(() => run({ ...pool, nodes: pool.nodes.map(n => (n.id === 'g' ? { ...n, type: 'parallel' } : n)), edges: [{ from: 'x', to: 'g' }] }),
      [SCENE_FILE, '図 s', 'edges[0]', 'x → g', 'ゲートウェイ', 'メッセージフロー']);
    run({ lanes: ['A', { label: '外', pool: '外' }], nodes: [{ id: 'st', type: 'start', lane: 1, col: 1 }, { id: 'x', label: '送る', lane: 2, col: 2 }], edges: [{ from: 'x', to: 'st' }] });
    run({ lanes: ['A', 'B'], nodes: [{ id: 'st', type: 'start', lane: 1, col: 1 }, { id: 'en', type: 'end', lane: 1, col: 2 }, { id: 'db', type: 'store', label: '記録', lane: 2, col: 3 }],
      edges: [{ from: 'st', to: 'en' }, { from: 'en', to: 'db' }] });
  });

  // 線の名前は <from>-<to>。箱の id に - があると、別の線や箱が同じ名前になる（a→b-c と a-b→c は「a-b-c」）
  test('線の名前（<from>-<to>）が、ほかの線・箱の名前と同じになるなら止まる（名前に - を使わない）', () => {
    const nodes = [{ id: 'a', label: 'A', lane: 1, col: 1 }, { id: 'a-b', label: 'AB', lane: 2, col: 1 }, { id: 'b-c', label: 'BC', lane: 1, col: 2 }, { id: 'c', label: 'C', lane: 2, col: 2 }];
    const err = assertFigureError(() => run({ lanes: ['A', 'B'], nodes, edges: [{ from: 'a', to: 'b-c' }, { from: 'a-b', to: 'c' }] }),
      [SCENE_FILE, '図 s', 'edges[1]', '「a-b-c」', 'a → b-c', '- を使わない']);
    assert.ok(!err.message.includes('型の layout'), err.message);
    const box = [{ id: 'a', label: 'A', lane: 1, col: 1 }, { id: 'b', label: 'B', lane: 1, col: 2 }, { id: 'a-b', label: 'AB', lane: 2, col: 2 }];
    assertFigureError(() => run({ lanes: ['A', 'B'], nodes: box, edges: [{ from: 'a', to: 'b' }] }), [SCENE_FILE, '図 s', 'edges[0]', '「a-b」', '箱 a-b', '- を使わない']);
  });

  test('sub は文字（数などはエラー）', () => {
    assertFigureError(() => run({ nodes: NODES.map((x, j) => (j === 1 ? { ...x, sub: 5 } : x)) }), [SCENE_FILE, '図 s', 'nodes[1]', 'sub', '文字']);
  });
  test('レーンの名前が重なると止まる', () => {
    assertFigureError(() => run({ lanes: ['エンジニア', 'AI', 'AI'] }), [SCENE_FILE, '図 s', 'lanes の名前「AI」が重なる']);
  });
  // ひし形・丸の辺は線 1 本（箱の上下の辺は入る線を 2 本まで受ける。下の「1 つの辺に 2 本」）
  test('線を通せない（つなぐ辺がほかの線で埋まっている。ひし形の 1 つの辺に線は 1 本）', () => {
    const nodes = [{ id: 'a', label: 'A', lane: 1, col: 2 }, { id: 'b', type: 'decision', lane: 2, col: 2 }, { id: 'c', label: 'C', lane: 3, col: 2 },
      { id: 'd', label: 'D', lane: 2, col: 1 }, { id: 'e', label: 'E', lane: 2, col: 3 }];
    const edges = [{ from: 'a', to: 'b' }, { from: 'c', to: 'b' }, { from: 'd', to: 'b' }, { from: 'e', to: 'b' }];
    assertFigureError(() => run({ nodes, edges }), [SCENE_FILE, '図 s', 'edges[3]', 'e → b', '通せない']);
    run({ nodes, edges: edges.slice(0, 3) });
  });
  // 直し方に omit を勧めない。omit は並べた後に当たるので、omit しても同じエラーで止まる（2026-12-09 のレビュー types-10）
  test('線を通せない（同じ列で間のレーンに箱がある）。直し方は omit でなく、edges から外して場面の edges に via で引く', () => {
    const nodes = [{ id: 'a', label: 'A', lane: 1, col: 1 }, { id: 'b', label: 'B', lane: 2, col: 1 }, { id: 'c', label: 'C', lane: 3, col: 1 }];
    const err = assertFigureError(() => run({ nodes, edges: [{ from: 'a', to: 'c' }] }), [SCENE_FILE, '図 s', 'a → c', '通せない', 'edges から外', 'via']);
    assert.doesNotMatch(err.message, /omit/);
    assertFigureError(() => run({ nodes, edges: [{ from: 'a', to: 'c' }], omit: ['s.a-c'] }), ['a → c', '通せない']);
  });
  test('置き場所に入らない（幅・高さ）', () => {
    assertFigureError(() => run({ area: [100, 270, 700, 600] }), [SCENE_FILE, '図 s', '置き場所に入らない', '幅']);
    assertFigureError(() => run({ area: [100, 270, 1720, 300] }), [SCENE_FILE, '図 s', '置き場所に入らない', '高さ']);
  });
});

describe('swimlane: 決まった動き', () => {
  const stepOf = (motion, fig) => expandOne(META, fig || LANE, { steps: [{ caption: '一', motion: [motion] }] }).steps[0];
  const atOf = (s, id, kind) => s.motion.find(m => m.on === id && (!kind || m.do === kind)).at;

  test('reveal: プールの枠 → 区切りの線とレーンの名前が上から → 列の順に、線が伸びて箱が出る（戻りの線はひし形のあと）', () => {
    const s = stepOf({ do: 'reveal', on: 's', at: 0.2 });
    assert.equal(atOf(s, 's.pool.1'), 0.2);
    assert.ok(!s.motion.some(m => m.on === 's.pool.1.head'), '名前の列の縦線が伸びる');
    assert.ok(atOf(s, 's.lane.1') > atOf(s, 's.pool.1'));
    assert.ok(atOf(s, 's.lane.2') > atOf(s, 's.lane.1') && atOf(s, 's.lane.3') > atOf(s, 's.lane.2'));
    assert.ok(atOf(s, 's.div.1', 'grow') < atOf(s, 's.div.2', 'grow'));
    assert.equal(s.set['s.div.1'], 'plain');
    assert.ok(atOf(s, 's.q') > atOf(s, 's.lane.3'), '箱がレーンより先に出る');
    const order = ['s.q', 's.think', 's.search', 's.ok', 's.answer', 's.read'];
    order.reduce((a, b) => { assert.ok(atOf(s, b, 'pop') > atOf(s, a, 'pop'), `${b} が ${a} より先に出る`); return b; });
    assert.ok(atOf(s, 's.think-search', 'grow') < atOf(s, 's.search', 'pop'), '線が箱より先に伸びない');
    assert.ok(atOf(s, 's.ok-think', 'grow') > atOf(s, 's.ok', 'pop'), '戻りの線がひし形より先に伸びる');
    assert.equal(atOf(s, 's.ok.name', 'pop'), atOf(s, 's.ok', 'pop'), 'ひし形の名前が一緒に出ない');
    assert.equal(s.set['s.ok-think'], 'plain');
  });

  test('trace（choose でひし形の先を選ぶ）: 開始の丸から終了の丸へ。通った箱は済み、終わりは今ここ', () => {
    const s = stepOf({ do: 'trace', on: 's', choose: { 's.ok': 's.answer' } });
    ['s.q', 's.think', 's.search', 's.answer'].forEach(id => assert.equal(s.set[id], 'done', id));
    assert.equal(s.set['s.read'], 'active');
    assert.equal(s.set['s.ok'], undefined, 'ひし形に ✓ が付く');
    assert.ok(s.motion.some(m => m.do === 'ripple' && m.on === 's.ok'), 'ひし形で波紋が出ない');
    // 通った線は全部（札のある「はい」も）印が進み、印と一緒に光って伸びて active で残る（印は札の所では消える〈engine〉）
    assertTracedEdges(s, ['s.q-think', 's.think-search', 's.search-ok', 's.ok-answer', 's.answer-read']);
    assert.ok(s.delay['s.ok-answer'] > s.delay['s.search-ok'] && s.delay['s.ok-answer'] < s.delay['s.answer']);
    assert.ok(!s.motion.some(m => m.on === 's.ok-think') && s.set['s.ok-think'] === undefined, '選ばなかった線を通る');
    assert.ok(s.delay['s.read'] > s.delay['s.answer'] && s.delay['s.answer'] > s.delay['s.q']);
    // 印は速く出て、着く箱の手前でゆっくり止まる（短い線でも、動きの途中で出た箱に重ならない）
    s.motion.filter(m => m.do === 'packet').forEach(m => assert.equal(m.ease, 'out', m.on));
  });

  test('trace（「いいえ」で戻る）: 前に通った箱に戻ったら、そこで止まって今ここ', () => {
    const s = stepOf({ do: 'trace', on: 's', choose: { 's.ok': 's.think' } });
    assert.equal(s.set['s.think'], 'active');
    assert.equal(s.set['s.answer'], undefined);
    const p = s.motion.filter(m => m.do === 'packet').map(m => m.on);
    assert.deepEqual(p, ['s.q-think', 's.think-search', 's.search-ok', 's.ok-think']);
    assertTracedEdges(s, p);
    const again = stepOf({ do: 'trace', on: 's', from: 's.think', choose: { 's.ok': 's.answer' } });
    assert.equal(again.set['s.q'], undefined, 'from より前を通る');
    assert.equal(again.set['s.think'], 'done');
  });

  test('trace（並行）: 印が 2 つに分かれて同時に進み、合流で 1 つに戻る', () => {
    const s = stepOf({ do: 'trace', on: 's' }, PAR);
    const at = id => s.motion.find(m => m.do === 'packet' && m.on === id).at;
    assert.equal(at('s.fork-mail'), at('s.fork-save'));
    assert.equal(at('s.mail-join'), at('s.save-join'));
    assert.equal(s.motion.filter(m => m.do === 'packet' && m.on === 's.join-out').length, 1);
    assert.ok(at('s.join-out') > at('s.mail-join'));
    assert.equal(s.set['s.out'], 'active');
    assert.ok(!s.motion.some(m => m.on === 's.save-db' && m.do === 'packet'), 'データの保管所へ印が流れる');
  });

  test('trace（並行・枝の長さが違う）: 合流は全部の枝がそろってから 1 つで進み、合流のひし形は今ここにならない', () => {
    const LONG = { ...PAR,
      nodes: PAR.nodes.filter(n => n.id !== 'db').map(n => (['join', 'out'].includes(n.id) ? { ...n, col: n.col + 1 } : n)).concat([{ id: 'check', label: '確かめる', lane: '処理', col: 4 }]),
      edges: [{ from: 'in', to: 'fork' }, { from: 'fork', to: 'mail' }, { from: 'fork', to: 'save' }, { from: 'mail', to: 'join' },
        { from: 'save', to: 'check' }, { from: 'check', to: 'join' }, { from: 'join', to: 'out' }] };
    const s = stepOf({ do: 'trace', on: 's' }, LONG);
    const at = id => s.motion.find(m => m.do === 'packet' && m.on === id).at;
    assert.ok(at('s.join-out') > at('s.check-join'), '長い枝が着く前に合流から先へ進む');
    assert.equal(s.motion.filter(m => m.do === 'packet' && m.on === 's.join-out').length, 1);
    assert.equal(s.set['s.join'], undefined, '合流のひし形が今ここ（止まった所）になる');
    assert.equal(s.set['s.out'], 'active');
  });

  test('trace の札の字（text）が線に収まらないと止まる（印は着く箱の手前でゆっくり止まるので、字の札は箱に重なる）', () => {
    assertFigureError(() => stepOf({ do: 'trace', on: 's', choose: { 's.ok': 's.answer' }, text: '質問' }), [SCENE_FILE, '図 s', '札「質問」', '収まらない']);
  });

  test('trace の text（札の字）は文字（数などはエラー）', () => {
    assertFigureError(() => stepOf({ do: 'trace', on: 's', text: 5 }), [SCENE_FILE, '図 s', 'trace の text', '文字']);
  });

  test('trace のデータの間違い（choose の先がつながっていない・無い名前）', () => {
    assertFigureError(() => stepOf({ do: 'trace', on: 's', choose: { 's.ok': 's.read' } }), [SCENE_FILE, '図 s', 'choose', 's.ok', 's.read']);
    assertFigureError(() => stepOf({ do: 'trace', on: 's', choose: { 's.think': 's.search' } }), [SCENE_FILE, '図 s', 'choose', 'ひし形']);
    assertFigureError(() => stepOf({ do: 'trace', on: 's', from: 's.zz' }), [SCENE_FILE, '図 s', 'from']);
  });

  test('build と同じ検証の通る部品だけになる（normalizeScene で秒数が決まる）', () => {
    const raw = {
      no: 1, title: '見出し', figures: [{ ...LANE }],
      steps: [{ caption: '一', motion: [{ do: 'reveal', on: 's' }] }, { caption: '二', motion: [{ do: 'trace', on: 's', choose: { 's.ok': 's.answer' } }] }],
    };
    const sc = META.normalizeScene(raw, SCENE_FILE);
    sc.steps.forEach(st => st.motion.forEach(m => assert.ok(META.MOTIONS.includes(m.do), m.do)));
    assert.ok(sc.dur > 8 && sc.dur < 25, `場面 ${sc.dur} 秒`);
  });
});

// ---------------------------------------------------------------- 元の tech（slidegen の swimlane・trial-types/01.png）に合わせる（第 2 回）
// 札は線の横の字（線を切らない）・枠と区切りは細い灰・いちばん下にデータの帯・「変わる」の札・横に出て上から入る線を先に・レーンの名前を大きく、高さをそろえる
// 3 レーン＋データの帯は既定の area（高さ 600）に入らない（ゲートウェイと戻りの線のある帯が約 255px。約 689px 要る）ので、
// 仕組み（システム）の Claude Code をデータの帯にする（探す・記録を置く）
const DATA = {
  id: 's', type: 'swimlane', lanes: LANES.slice(0, 2), dataLane: 'Claude Code',
  nodes: NODES.map(n => (n.id === 'answer' ? { ...n, changed: true } : n)).concat([{ id: 'log', type: 'store', label: '記録', lane: 'Claude Code', col: 5 }]),
  edges: EDGES.concat([{ from: 'answer', to: 'log' }]),
};
// 1 つの箱の上の辺に、左から来る線（横に出て上から入る）と、右から戻る線（帯の上側）の 2 本が入る形（元の絵の「入居者へ架電」）
const TWO_TOP = {
  id: 's', type: 'swimlane', lanes: ['不動産会社', 'コールセンター'],
  nodes: [{ id: 'fax', label: '申込書を FAX', lane: 1, col: 1 }, { id: 'call', label: '入居者へ架電', lane: 2, col: 2 },
    { id: 'ok', type: 'decision', label: 'つながった？', lane: 2, col: 3 }, { id: 'end', type: 'end', lane: 2, col: 4 }],
  edges: [{ from: 'fax', to: 'call' }, { from: 'call', to: 'ok' }, { from: 'ok', to: 'call', label: 'いいえ', route: 'above' }, { from: 'ok', to: 'end', label: 'はい' }],
};
const SIDES = ['above', 'below', 'left', 'right'];

describe('swimlane: 元の tech に合わせた表し方', () => {
  test('SL1: 札は線の横の字（labelPos。線に乗る丸札にしない）。線を切らず、箱・名前・区切りの線から 8px 以上', () => {
    [run({}), run({ area: WIDE }), expandOne(META, DATA), expandOne(META, TWO_TOP), expandOne(META, LOOP_BELOW), expandOne(META, DOWN_GATE)].forEach((out, i) => {
      out.edges.filter(e => e.label).forEach(e => assert.ok(SIDES.includes(e.labelPos), `形 ${i}: ${e.id} の札が線の横でない（${e.labelPos}）`));
      assert.deepEqual(labelCutsOwnLine(out), [], `形 ${i}: 札が自分の線を切る`);
      assert.deepEqual(labelProblems(out), [], `形 ${i}`);
      assert.deepEqual(crossings(out), [], `形 ${i}`);
    });
  });

  test('SL1: 札の側（横の線は上〈ふさがれば下〉、縦の線は右、戻りの線は横の部分の上〈下側を通る線は下〉）', () => {
    const e = byId(run({}).edges);
    assert.equal(e['s.ok-answer'].labelPos, 'above', '横の線の札が上でない');
    // 帯の上側を通る戻りの線の札は、横の部分の上（区切りの線にかかるなら下〈札の下に箱の無い所〉）
    assert.ok(['above', 'below'].includes(e['s.ok-think'].labelPos), e['s.ok-think'].labelPos);
    assert.equal(e['s.ok-think'].labelSeg, 1, '戻りの線の札が横の部分にない');
    const roomy = byId(run({ area: [100, 250, 1720, 630], nodes: NODES.filter(n => n.id !== 'search'), edges: [EDGES[3], EDGES[4], { from: 'think', to: 'ok' }] }).edges);
    assert.equal(roomy['s.ok-think'].labelPos, 'above', '帯に余りがあるのに戻りの線の札が上でない');
    const b = byId(expandOne(META, LOOP_BELOW).edges);
    assert.equal(b['s.c-b'].labelPos, 'below');
    assert.equal(b['s.c-b'].labelSeg, 1);
    const g = byId(expandOne(META, DOWN_GATE).edges);
    assert.equal(g['s.ok-a'].labelPos, 'right', '同じ列で下のレーンへの縦の線の札が右でない');
  });

  test('SL1: 横に出て上から入る折れ線の札は、横の部分の上（横の部分が札より短いときは縦の部分の右）', () => {
    const fig = { id: 's', type: 'swimlane', area: WIDE, lanes: ['A', 'B'],
      nodes: [{ id: 'g', type: 'decision', label: 'つながった？', lane: 1, col: 1 }, { id: 'b', label: '電力会社へ申込', lane: 2, col: 3 }, { id: 'c', label: 'かけ直す', lane: 2, col: 1 }],
      edges: [{ from: 'g', to: 'b', label: 'はい' }, { from: 'g', to: 'c', label: 'いいえ' }] };
    const out = expandOne(META, fig), e = byId(out.edges)['s.g-b'];
    assert.equal(e.fromSide, 'r');
    assert.equal(e.toSide, 't');
    assert.equal(e.labelSeg, 0);
    assert.equal(e.labelPos, 'above');
    assert.deepEqual(labelProblems(out), []);
  });

  test('SL1: 札のための列のあいだが丸札のときより詰まる（いちばん狭い area で「はい」の線の箱のあいだ）', () => {
    // 丸札（線の真ん中）では、札つきの横の線の箱のあいだに「丸札の幅＋2×20＋厚み＋矢印 14」が要った。横の札は「札の幅＋2×（8＋厚み）＋矢印 14」
    const need = Number(/約 (\d+)px 要る/.exec(assertFigureError(() => run({ area: [100, 270, 900, 600] }), ['幅']).message)[1]);
    const out = run({ area: [100, 270, need, 600] }), n = byId(out.nodes);
    const gap = n['s.answer'].x - (n['s.ok'].x + n['s.ok'].w), old = wideLabelW(META)('はい') + 2 * 20 + DEPTH + 14;
    assert.ok(gap <= old - 30, `箱のあいだ ${gap}px（丸札のときは ${old}px）`);
    assert.deepEqual(labelProblems(out), []);
  });

  test('SL2: 区切りの線は細い灰（tone gray・weight thin）、プールの枠は灰。名前の列の縦線は無い', () => {
    const out = run({}), e = byId(out.edges), n = byId(out.nodes);
    ['s.div.1', 's.div.2'].forEach(id => { assert.equal(e[id].tone, 'gray', id); assert.equal(e[id].weight, 'thin', id); });
    assert.equal(n['s.pool.1'].tone, 'gray');
    assert.ok(!out.edges.some(x => /head/.test(x.id)) && !out.nodes.some(x => /head/.test(x.id)), '名前の列の縦線が残る');
    // 流れの線は tone・weight を書かない（状態で色が変わる今の線のまま）
    ['s.q-think', 's.ok-answer'].forEach(id => { assert.equal(e[id].tone, undefined); assert.equal(e[id].weight, undefined); });
  });

  test('SL3: dataLane はいちばん下の帯（薄い灰の塗り band.N）。保管所を置け、帯は枠の幅いっぱい・プールの枠のあと', () => {
    const out = expandOne(META, DATA), n = byId(out.nodes), B = bands(out);
    assert.deepEqual(B.map(b => b.id), ['s.lane.1', 's.lane.2', 's.lane.3']);
    assert.equal(n['s.lane.3'].label, 'Claude Code');
    assert.equal(n['s.band.3'] && n['s.band.2'], undefined, 'ほかのレーンに帯がある');
    const band = n['s.band.3'], pool = n['s.pool.1'];
    assert.equal(band.kind, 'frame');
    assert.equal(band.fill, 'grayTint');
    assert.equal(band.tone, 'gray');
    // 帯はプールの枠の内側に左右と下を 16px 空ける（check の「囲む枠の内側の線から 16px」）。上は区切りの線にそろえる
    const IN = META.MARGIN.inset;
    assert.equal(band.x, pool.x + IN);
    assert.equal(band.w, pool.w - 2 * IN);
    assert.ok(Math.abs(band.y - B[2].y0) <= 1, `帯の上 ${band.y} / 区切りの線 ${B[2].y0}`);
    assert.equal(band.y + band.h, pool.y + pool.h - IN, '帯がプールのいちばん下にない');
    // 帯の中の箱（厚みを含む）は帯の線から 16px 以上
    ['s.search', 's.log'].forEach(id => {
      const o = outline(n[id], DEPTH);
      assert.ok(o.x - band.x >= IN && band.x + band.w - (o.x + o.w) >= IN && o.y - band.y >= IN && band.y + band.h - (o.y + o.h) >= IN, `${id} が帯の線に近い`);
    });
    assert.ok(out.nodes.indexOf(band) > out.nodes.indexOf(pool), '帯がプールの枠より先（枠の白い塗りに隠れる）');
    const cy = id => n[id].y + n[id].h / 2;
    assert.ok(cy('s.log') > B[2].y0 && cy('s.log') < B[2].y1, '保管所がデータの帯にない');
    assert.equal(byId(out.edges)['s.answer-log'].dotted, true);
    assert.deepEqual(crossings(out), []);
    assertInArea(out.nodes, META.FIGURE_AREA, DEPTH);
  });

  test('SL3: dataLane の間違い（文字でない・レーンの名前と重なる）', () => {
    assertFigureError(() => run({ dataLane: 5 }), [SCENE_FILE, '図 s', 'dataLane', '文字']);
    assertFigureError(() => run({ dataLane: 'AI' }), [SCENE_FILE, '図 s', 'dataLane', '「AI」', '重なる']);
  });

  test('SL4: changed の箱に「変わる」の札（右・lime）。changeTag で字を変えられる。上の線は札を避けて左へ', () => {
    const out = expandOne(META, DATA), n = byId(out.nodes);
    assert.equal(n['s.answer'].tag, '変わる');
    assert.equal(n['s.answer'].tagPos, 'right');
    assert.equal(n['s.answer'].tagTone, 'lime');
    assert.equal(n['s.think'].tag, undefined);
    assert.equal(byId(expandOne(META, { ...DATA, changeTag: '新しい' }).nodes)['s.answer'].tag, '新しい');
    // 札（上へ 23px はみ出す）が、帯の上の区切りの線から 8px 以上
    const B = bands(out), t = tagRects(out).find(x => x.id === 's.answer').r;
    assert.ok(t.y - B[1].y0 >= META.MARGIN.badge, `札と区切りの線が ${t.y - B[1].y0}px`);
    // 上の辺に入る線は、札の左を通る
    const fig = { ...TWO_TOP, nodes: TWO_TOP.nodes.map(x => (x.id === 'call' ? { ...x, changed: true } : x)), edges: TWO_TOP.edges.filter(e => !e.route) };
    const o2 = expandOne(META, fig), e = byId(o2.edges)['s.fax-call'], tr = tagRects(o2).find(x => x.id === 's.call').r;
    assert.equal(e.toSide, 't');
    assert.ok(e.toShift < 0, '札のある箱の上に入る線が左に寄らない');
    const end = edgeGeometries(E, o2).find(g => g.e.id === 's.fax-call').geo.pts.slice(-1)[0];
    assert.ok(end.x + 16 <= tr.x, `線（x ${end.x}）が札（x ${tr.x}〜）にかかる`);
    assert.deepEqual(labelProblems(o2), []);
  });

  test('SL4: changed は箱（process・store）だけ・changeTag は文字', () => {
    assertFigureError(() => run({ nodes: NODES.map(x => (x.id === 'ok' ? { ...x, changed: true } : x)) }), [SCENE_FILE, '図 s', 'ok', 'changed', '箱']);
    assertFigureError(() => run({ nodes: NODES.map(x => (x.id === 'think' ? { ...x, changed: 'yes' } : x)) }), [SCENE_FILE, '図 s', 'changed', 'true']);
    assertFigureError(() => run({ changeTag: 3 }), [SCENE_FILE, '図 s', 'changeTag', '文字']);
  });

  test('SL5: 別のレーンへは、横に出て上（下）から入る線を先に使う', () => {
    const e = byId(run({}).edges);
    assert.equal(e['s.q-think'].fromSide, 'r', '開始の丸から横に出ない');
    assert.equal(e['s.q-think'].toSide, 't', '上から入らない');
    assert.equal(e['s.answer-read'].fromSide, 'r');
    assert.equal(e['s.answer-read'].toSide, 'b');
  });

  test('SL5: 1 つの辺に入る線は 2 本まで。左から来る線は左、戻りの線は右に寄せ、交わらない', () => {
    const out = expandOne(META, TWO_TOP), e = byId(out.edges);
    assert.equal(e['s.fax-call'].toSide, 't');
    assert.equal(e['s.ok-call'].toSide, 't');
    assert.ok(e['s.fax-call'].toShift < 0 && e['s.ok-call'].toShift > 0, `寄せ方: ${e['s.fax-call'].toShift} / ${e['s.ok-call'].toShift}`);
    const w = byId(out.nodes)['s.call'].w;
    assert.equal(Math.abs(e['s.fax-call'].toShift), Math.min(w / 4, 32));
    assert.deepEqual(crossings(out), []);
    assert.deepEqual(labelProblems(out), []);
    // 2 本の線の端が同じ点にならない
    const G = edgeGeometries(E, out).filter(g => g.e.to === 's.call').map(g => g.geo.pts.slice(-1)[0].x);
    assert.ok(Math.abs(G[0] - G[1]) >= 2 * 16, `入る点の間が ${Math.abs(G[0] - G[1])}px`);
  });

  test('SL5: 名前のある丸・ひし形は、上か下を名前のために空けて線を通す', () => {
    const out = run({}), e = byId(out.edges), n = byId(out.nodes);
    const sides = id => out.edges.filter(x => x.from === id).map(x => x.fromSide).concat(out.edges.filter(x => x.to === id).map(x => x.toSide));
    ['s.ok', 's.q', 's.read'].forEach(id => assert.ok(!(sides(id).includes('t') && sides(id).includes('b')), `${id} の上下が両方ふさがる`));
    assert.ok(n['s.ok.name']);
    assert.ok(e['s.search-ok']);
  });

  test('SL6: レーンの名前は 28px。area に入るときは全部のレーンの高さをそろえる（入らなければ中身の高さのまま）', () => {
    [run({}), expandOne(META, DATA), expandOne(META, PAR)].forEach(out => {
      const n = byId(out.nodes);
      Object.keys(n).filter(id => /^s\.lane\.\d+$/.test(id)).forEach(id => assert.equal(n[id].size, 28, id));
    });
    [expandOne(META, PAR), expandOne(META, LOOP_BELOW), expandOne(META, DOWN_GATE)].forEach((out, i) => {
      const hs = bands(out).map(b => b.y1 - b.y0);
      assert.ok(Math.max(...hs) - Math.min(...hs) <= 1, `形 ${i}: レーンの高さ ${hs.join('・')}`);
    });
    // そろえると入らない（3 本 × いちばん高い帯 > 600）ときは、中身の高さのまま入る
    const hs = bands(run({})).map(b => b.y1 - b.y0);
    assert.ok(Math.max(...hs) - Math.min(...hs) > 1);
    assertInArea(run({}).nodes, META.FIGURE_AREA, DEPTH);
  });
});

describe('swimlane: 元の tech に合わせた動き', () => {
  const stepOf = (motion, fig) => expandOne(META, fig || LANE, { steps: [{ caption: '一', motion: [motion] }] }).steps[0];
  const atOf = (s, id, kind) => s.motion.find(m => m.on === id && (!kind || m.do === kind)).at;
  test('reveal: データの帯は最後のレーンの名前と一緒に出る。「変わる」の箱は全部の箱のあとに波紋', () => {
    const s = stepOf({ do: 'reveal', on: 's', at: 0.2 }, DATA);
    // 帯は名前の拍で先に出て（行き過ぎない）、名前は帯が出きってから
    const band = s.motion.find(m => m.on === 's.band.3' && m.do === 'pop'), name = s.motion.find(m => m.on === 's.lane.3' && m.do === 'pop');
    assert.equal(band.ease, 'out');
    assert.ok(name.at >= band.at + band.dur - 1e-9 && name.at - band.at < 1, `帯 ${band.at}・名前 ${name.at}`);
    const lastPop = Math.max(...s.motion.filter(m => m.do === 'pop').map(m => m.at));
    const r = s.motion.filter(m => m.do === 'ripple' && m.on === 's.answer');
    assert.equal(r.length, 1, '「変わる」の箱に波紋が出ない');
    assert.ok(r[0].at > lastPop, '波紋が全部の箱より先');
    assert.equal(s.set['s.div.1'], 'plain');
  });
});

// ---------------------------------------------------------------- 保管所の形を選ぶ（2026-12-09 user「可変にして資料によるやろ」）
// 保管所（type store）は、図ごと（storeShape）と箱ごと（shape）に、円柱（BPMN のデータの保管所。既定）か、左右が開いた横長の長方形
// （元の tech・DFD の形。slidegen の openRect「円柱にしない」）を選べる。箱ごとの shape が図ごとの storeShape に勝つ。type data は既定が開いた長方形
describe('swimlane: 保管所の形（storeShape・shape）', () => {
  const parts = out => ({ nodes: out.nodes, edges: out.edges });   // 並べた結果（場面に残る図のデータ〈storeShape〉は外す）
  const withLog = extra => ({ ...DATA, nodes: DATA.nodes.map(n => (n.id === 'log' ? { ...n, ...extra } : n)) });
  const shapeOf = (fig, id) => byId(expandOne(META, fig).nodes)[`s.${id}`].shape;

  test('既定は今の形のまま（store は円柱、data は開いた長方形）', () => {
    assert.equal(shapeOf(DATA, 'log'), 'cylinder');
    assert.equal(shapeOf(withLog({ type: 'data' }), 'log'), 'open');
  });

  test('storeShape: open で store が左右の開いた長方形（仕切りなし）。線は点線のまま、並べ方の決まりも保つ', () => {
    const out = expandOne(META, { ...DATA, storeShape: 'open' }), n = byId(out.nodes), e = byId(out.edges);
    assert.equal(n['s.log'].shape, 'open');
    assert.equal(n['s.log'].head, undefined);
    assert.equal(n['s.log'].label, '記録');
    assert.equal(e['s.answer-log'].dotted, true, '保管所への線が点線でない');
    assertInArea(out.nodes, META.FIGURE_AREA, DEPTH);
    assertNoOverlap(boxes(out), GAP, DEPTH);
    assert.deepEqual(labelProblems(out), []);
    assert.deepEqual(crossings(out), []);
    // storeShape: cylinder は既定と同じ
    assert.deepEqual(parts(expandOne(META, { ...DATA, storeShape: 'cylinder' })), parts(expandOne(META, DATA)));
  });

  test('箱ごとの shape が図の storeShape に勝つ（data も円柱にできる）', () => {
    assert.equal(shapeOf({ ...withLog({ shape: 'cylinder' }), storeShape: 'open' }, 'log'), 'cylinder');
    assert.equal(shapeOf(withLog({ shape: 'open' }), 'log'), 'open');
    assert.equal(shapeOf(withLog({ type: 'data', shape: 'cylinder' }), 'log'), 'cylinder');
    assert.equal(shapeOf({ ...withLog({ type: 'data' }), storeShape: 'cylinder' }, 'log'), 'open', 'storeShape が data の形を変えた');
  });

  test('開いた長方形の箱は字より大きい（build の「箱が小さいかもしれない」が出ない）。changed の札と sub も付く', () => {
    const out = expandOne(META, { ...withLog({ sub: 'ログ', changed: true }), storeShape: 'open' });
    const n = byId(out.nodes)['s.log'];
    const need = META.contentNeed(n, [{ text: n.label, size: n.size }], true, META.MARGIN, META.textUnits);
    assert.ok(need.w <= n.w + 1 && need.h <= n.h + 1, `要る ${Math.round(need.w)}×${Math.round(need.h)} / ${n.w}×${n.h}`);
    assert.equal(n.sub, 'ログ');
    assert.equal(n.tag, '変わる');
    assert.deepEqual(labelProblems(out), []);
  });

  test('trace は開いた長方形の保管所への点線も通らない（印はプールの中の順番の流れだけ）', () => {
    const s = expandOne(META, { ...DATA, storeShape: 'open' }, { steps: [{ caption: '一', motion: [{ do: 'trace', on: 's', choose: { 's.ok': 's.answer' } }] }] }).steps[0];
    assert.ok(!s.motion.some(m => m.on === 's.answer-log'), '保管所への線を通った');
    assert.ok(!('s.log' in s.set), '保管所に状態を入れた');
  });

  test('storeShape・shape の間違いで止まる（値と、書ける箱）', () => {
    assertFigureError(() => expandOne(META, { ...DATA, storeShape: 'box' }), [SCENE_FILE, '図 s', 'storeShape', 'cylinder', 'open']);
    assertFigureError(() => expandOne(META, withLog({ shape: 'circle' })), [SCENE_FILE, '図 s', 'log', 'shape', 'cylinder', 'open']);
    assertFigureError(() => run({ nodes: NODES.map(x => (x.id === 'think' ? { ...x, shape: 'open' } : x)) }), [SCENE_FILE, '図 s', 'think', 'shape', '保管所']);
  });
});
