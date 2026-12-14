// 図の大きさ（size: 'auto'。既定）を、見本の全場面（examples/figures の 01〜28）で確かめる。型ごとのテストは基準の大きさ（size: 'fixed'）で
// 並べ方を見るので、ここでは「基準で守れていた決まりが、大きくしても守れる」ことを全部の型について見る:
//   area に収まる（厚みを含む）・箱どうしのすき間が決まり（24px〈枠とは 16px〉か基準のすき間の狭いほう）を下回らない・型の中の線がほかの箱と札を横切らない・倍率は LIMIT.max まで・
//   字は LIMIT.font px まで（基準で超えている大きな数〈numbers・chart〉の図は大きくしない）・reveal と trace の時刻が変わらない・
//   字のある箱の「字の入る広さ」を、基準か LIMIT.room の小さいほうより下げない（auto で丸が小さくなり字が大きくなって、check の余白が足りなくなった）
// テーマで厚み（tech 8・dark 10・podcast 0）と並べ方が変わるので、3 つのテーマで回す（dark だけ options の案 1 が枠に 1px 入らなかった）
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { SKILL } from '../../scripts/lib/engine-files.mjs';
import { loadExplainer } from '../../scripts/build.mjs';
import { engine, plain } from '../helpers/engine.mjs';
import { byId, outline, gapOf, lineCrossings } from '../helpers/figures.mjs';

const WORK = join(SKILL, 'examples', 'figures');
const DIR = join(WORK, 'scenes');
const THEMES = ['tech', 'dark', 'podcast'];
const loadRaw = file => { const sink = []; vm.runInNewContext(readFileSync(join(DIR, file), 'utf8'), { SCENES: sink }); return sink[0]; };
const files = readdirSync(DIR).filter(f => /^\d\d-.*\.js$/.test(f)).sort();
const fixedOf = raw => ({ ...raw, figures: raw.figures.map(f => ({ ...f, size: 'fixed' })) });
const mineOf = id => list => list.filter(x => x.id.startsWith(`${id}.`));

function setup(theme) {
  const E = engine(loadExplainer(WORK, theme));
  const { META, EP } = E;
  const depth = META.DEPTH && META.DEPTH.on ? META.DEPTH.size : 0;
  // 字の入る広さ: 箱の大きさ ÷ 字に要る大きさ（build の「箱が小さいかもしれない」と同じ見積もり。✓ の分は除く）の、幅と高さの小さいほう
  const hasText = n => (n.label != null && n.label !== '') || n.sub || (n.lines && n.lines.length);
  const roomy = n => hasText(n) && !META.FRAMELESS.includes(n.kind) && !['frame', 'bar', 'span', 'arrow', 'arc'].includes(n.kind);
  const room = n => {
    const need = META.contentNeed(n, [{ text: n.label, size: n.size }], false, META.MARGIN, META.textUnits);
    return Math.min(need.w > 0 ? n.w / need.w : Infinity, need.h > 0 ? n.h / need.h : Infinity);
  };
  return { E, META, EP, FS: EP.figsize, depth, roomy, room };
}
const fontsOf = (EP, parts) => parts.nodes.flatMap(n => [n.label != null ? n.size || 30 : 0, n.sub ? n.subSize || 24 : 0, n.lines && n.lines.length ? n.lineSize || 24 : 0])
  .concat(parts.edges.map(e => (e.label ? EP.lib.labelDims(e).size : 0)));

// 1 つの図の確かめ（area・すき間・倍率・字の上限・線の横切り・時刻・字の入る広さ）
function checkFigure(S, raw, file, fig) {
  const { E, META, EP, FS, depth } = S;
  const auto = plain(META.expandFigures(raw, file)), base = plain(META.expandFigures(fixedOf(raw), file));
  const mine = mineOf(fig.id), an = mine(auto.nodes), bn = byId(mine(base.nodes));
  const area = fig.area || EP.figures.DEFAULT_AREA, [ax, ay, aw, ah] = area;
  const inArea = o => o.x >= ax - 0.05 && o.y >= ay - 0.05 && o.x + o.w <= ax + aw + 0.05 && o.y + o.h <= ay + ah + 0.05;
  an.forEach(n => {
    if (bn[n.id] && inArea(outline(bn[n.id], depth)) && n.kind !== 'arrow') assert.ok(inArea(outline(n, depth)), `${n.id} が area の外`);
  });
  checkGaps(META, an, bn, depth);
  const ref = an.find(n => n.w > 0 && bn[n.id] && bn[n.id].w > 0), k = ref ? ref.w / bn[ref.id].w : 1;
  assert.ok(k <= FS.LIMIT.max + 0.01, `倍率 ${k}`);
  const maxBase = Math.max(0, ...fontsOf(EP, { nodes: mine(base.nodes), edges: mine(base.edges) }));
  const maxAuto = Math.max(0, ...fontsOf(EP, { nodes: an, edges: mine(auto.edges) }));
  if (maxBase <= FS.LIMIT.font) assert.ok(maxAuto <= FS.LIMIT.font, `いちばん大きい字 ${maxAuto}px`);
  else assert.equal(k, 1, '基準で字の上限を超える図は大きくしない');
  const inner = out => ({ nodes: mine(out.nodes).filter(n => n.kind !== 'arrow'), edges: mine(out.edges) });
  const before = new Set(lineCrossings(E, inner(base), { skip: n => n.kind === 'frame' || n.overlap || n.translucent }));
  const after = lineCrossings(E, inner(auto), { skip: n => n.kind === 'frame' || n.overlap || n.translucent }).filter(x => !before.has(x));
  assert.deepEqual(after, [], '大きくしたら線が横切るようになった');
  // 時刻（reveal・trace が並べる動き・状態の切り替え・遅れ）は大きさで変わらない（packet の字の大きさ size だけが増える）
  const timing = out => JSON.stringify((out.steps || []).map(st => [(st.motion || []).map(m => [m.do, m.on, m.at, m.dur, m.ease, m.text, m.icon]), st.set || {}, st.delay || {}]));
  assert.equal(timing(auto), timing(base), '時刻が変わった');
  // 字の入る広さ（型が area に合わせて広げた箱が、大きくした字に対して狭くなり過ぎない）
  an.filter(n => S.roomy(n) && bn[n.id]).forEach(n => {
    const r0 = S.room(bn[n.id]), r1 = S.room(n);
    assert.ok(r1 >= Math.min(r0, FS.LIMIT.room) * (1 - FS.SHAPE_TOL.room), `${n.id} の字の入る広さが ${r1.toFixed(3)}（基準 ${r0.toFixed(3)}・下限 ${FS.LIMIT.room}）`);
  });
  return { auto, base, k };
}
function checkGaps(META, an, bn, depth) {
  an.forEach((a, i) => an.slice(i + 1).forEach(b => {
    if (a.kind === 'arrow' || b.kind === 'arrow' || !bn[a.id] || !bn[b.id]) return;
    if ([a, b].some(n => n.translucent || n.overlap)) return; // 重なってよい印（check も見ない。inspect.js の free）
    const g0 = gapOf(outline(bn[a.id], depth), outline(bn[b.id], depth));
    if (g0 < 0) return; // 枠の中の箱など、基準で重なるもの
    // 大きくした図は縮めた置き場所で並べ直したものなので、型が置き場所に合わせて広げていたすき間は狭くなりうる。
    // それでも、箱と箱の決まり（MARGIN.gap 24px）か、基準のすき間がそれより狭い組（字と箱など）は基準のすき間を下回らない
    // 枠（frame）と中の箱は、枠の内側の線から MARGIN.inset（16px）の決まり。字だけの箱（text など）は箱と箱の 24px の決まりの外
    // （check も見ない。inspect.js の margins）なので、型の決めた離れのうち狭いもの（8px 以上）を下回らない
    const frameless = n => META.FRAMELESS.includes(n.kind);
    const rule = frameless(a) || frameless(b) ? META.MARGIN.badge : a.kind === 'frame' || b.kind === 'frame' ? META.MARGIN.inset : META.MARGIN.gap;
    const g1 = gapOf(outline(a, depth), outline(b, depth)), want = Math.min(g0, rule);
    assert.ok(g1 >= want - 0.05, `${a.id} と ${b.id} のすき間が ${g1.toFixed(1)}px（${want.toFixed(1)}px 以上。基準は ${g0.toFixed(1)}px）`);
  }));
}

THEMES.forEach(theme => {
  describe(`図の大きさ auto: 見本の全場面で、基準の決まりを保つ（テーマ ${theme}）`, () => {
    const S = setup(theme);
    files.forEach(file => {
      const raw = loadRaw(file);
      (raw.figures || []).forEach(fig => {
        test(`${file} 図 ${fig.id}（${fig.type}）`, () => { checkFigure(S, raw, file, fig); });
      });
    });
  });

  // 型が area に合わせて決めていた形（段差・幅をそろえること・丸の大きさ・表の行）を、auto で崩さない
  describe(`図の大きさ auto: 型の形を保つ（テーマ ${theme}）`, () => {
    const S = setup(theme);
    const both = file => { const raw = loadRaw(file); return checkFigure(S, raw, file, raw.figures[0]); };
    test('21 timeline（ロードマップ）: 右上がりの段差（直径に対する上がり幅）を基準より下げない', () => {
      const { auto, base } = both('21-timeline.js');
      const rise = out => { const c = byId(out.nodes); return Math.min(...[1, 2, 3].map(i => (c[`y.${i}`].y - c[`y.${i + 1}`].y) / c[`y.${i}`].w)); };
      assert.ok(rise(auto) >= rise(base) - 0.01, `上がり幅 ${rise(auto).toFixed(3)}（基準 ${rise(base).toFixed(3)}）`);
    });
    test('04 erd: 基準で幅のそろっていた表は、auto でもそろう', () => {
      const { auto, base } = both('04-erd.js');
      const widths = out => out.nodes.filter(n => n.kind === 'table').map(n => n.w);
      const even = ws => Math.max(...ws) - Math.min(...ws) <= 1;
      if (even(widths(base))) assert.ok(even(widths(auto)), `表の幅 ${widths(auto).join('・')}（基準 ${widths(base).join('・')}）`);
    });
    test('04 erd: 大きくした表の下に空きが出ない（行の余白も同じ倍率。表の高さと中身の高さの差は、基準の差×倍率＋表の高さの 5%〈字と余白の切り捨ての分〉まで）', () => {
      const { auto, base, k } = both('04-erd.js');
      const bt = byId(base.nodes), needH = n => S.META.contentNeed(n, [{ text: n.label, size: n.size }], false, S.META.MARGIN, S.META.textUnits).h;
      auto.nodes.filter(n => n.kind === 'table').forEach(n => {
        const spare0 = bt[n.id].h - needH(bt[n.id]), spare1 = n.h - needH(n);
        assert.ok(spare1 <= spare0 * k + 0.05 * n.h, `${n.id} の下の空き ${spare1.toFixed(1)}px（基準 ${spare0.toFixed(1)}px・倍率 ${k.toFixed(2)}）`);
      });
    });
    test('26 matrix: 強調の丸（m.1）は、auto で基準より小さくならない', () => {
      const { auto, base } = both('26-matrix.js');
      assert.ok(byId(auto.nodes)['m.1'].w >= byId(base.nodes)['m.1'].w, `丸の直径 ${byId(auto.nodes)['m.1'].w}（基準 ${byId(base.nodes)['m.1'].w}）`);
    });
  });
});
