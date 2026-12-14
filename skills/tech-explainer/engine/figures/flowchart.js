/* 図の型 flowchart（フローチャート）。上から下へ 1 列。判断はひし形（問いの字は中）、戻りの線（loops）は列の左右に分け、出口（exit）は右へ抜ける。
 * 表し方は元の tech（slidegen の flowchart。pattern-gallery/38.png）に合わせる: 線の札は線の横の字（線を切らない）、注記（note）は箱の外の
 * 灰の等幅の小さい字、処理の箱の幅をそろえて 1 本の背骨に見せる。開始・終わりの丸は BPMN の丸の決まりのまま（swimlane とそろえる）
 * データ: nodes: [{ label: 'Slack に送る', sub: '回数を 1 足す', note: 'chat.postMessage', type: 'decision', yes: 'はい' }]（2〜6 個。上から順。label は必須。
 *           7 個以上は 2 つの図に分ける）
 *           type: process（既定。角丸の箱）・start（開始＝細い線の丸）・end（終わり＝太い線の丸）・decision（判断＝ひし形）。
 *           sub は箱の中の 2 行目の小さい字。note は箱の外の注記（灰の等幅 24px。箱の左に右寄せ。その段に左の戻りの線が通るときは箱の右に左寄せ。
 *           右にも出口か戻りの線があるときはエラー）。yes は判断から下の箱への線の札（判断だけ）
 *           処理・開始・終わりの箱は、いちばん広い箱の幅にそろえる（ひし形はそれ以上。出口の箱は字の幅）
 *         loops: [{ from: 4, to: 2, label: 'いいえ', side: 'left' }]（0〜3 本。from・to は nodes の 1 始まりの番号で、to は from より上。同じ from・to は 1 本だけ。
 *           side を省くと 1 本目は左・2 本目は右…と交互（右に回すと出口と交わるときは左。同じ側の線と範囲が一部だけ重なるときは反対の側）。
 *           同じ側は短いほうを内に重ねる（内の線の札〈線の外側〉の外を、外の線が通る）。同じ側の 2 本が 1 つの箱を共有するときは、つなぐ所を上下にずらす（同じ点につながない）。
 *           side を書いた 2 本が同じ側で範囲が一部だけ重なるとエラー）
 *         記法: 開始は最初の箱だけで、戻る先（loops の to）にしない。終わりは最後の箱だけで、線を出さない（途中で終えるときは exit の type: 'end'）。
 *           判断からは線（下・出口・戻り）を 2 本以上出す。処理・開始から出す線は 1 本だけ（分かれるのは判断だけ。trace の choose は判断で選ぶ）
 *         exit: { from: 3, label: 'いいえ', box: '終わり' か { label, sub }, type: 'end' }（右へ抜ける出口。配列で 2 つまで。1 つの箱から 1 つ。type: 'end' で終わりの丸）
 * 札: 線の横の枠の無い字（labelPos）。yes は線の右（段のあいだの真ん中に置く）、戻りの線は縦の部分の外側（左の線は左）、出口は線の上
 * 名前: 箱 1〜n・<n>.exit（出口）・<n>.note（注記の字）／線 <i>-<i+1>（下へ）・<n>-exit（出口へ）・<from>-<to>（戻り）
 * 決まった動き: reveal＝上から順に、線が伸びて箱が出る（注記は箱の 0.15 秒あと。出口と戻りの線は、その箱のすぐあと。線の横の札は線が札の所まで伸びてから〈engine〉）
 *               trace＝上から印（packet）が進む。判断は下へ（下が無ければ先に書いた出口、なければ戻り。choose: { '<図>.3': '<図>.3.exit' } で選ぶ）、
 *                     ひし形で波紋。前に通った箱へ戻ったら、そこで止まる。通った線は active（印と一緒に光って伸び、光ったまま残る。
 *                     線の横の札では印を消さずに通しで進む）、通った箱は done（✓）、止まった所は active、
 *                     ひし形は波紋だけ。from・to・choose・text・icon（札の字が線に収まらない〈動きの途中で箱に重なる〉ときはエラー）。
 *                     印は ease: 'out'（速く出て、着く箱の手前でゆっくり止まる。短い線でも、動きの途中の 1/3・2/3 で出た箱に重ならない）
 * 強調の箱は場面の set（{ 'f.4': 'active' }）、補足の面は右に自分の card を置いてつなぐ（元の絵の右の面）
 */
(function (global) {
  'use strict';
  const MAX = { nodes: 6, loops: 3, exit: 2 };
  const SIZE = { box: 26 };                                   // 字の大きさ px（sub は 24）
  const MIN = { boxW: 200, boxH: 60, diaH: 96 };              // 処理の箱・ひし形の下限
  const GAP_Y = { min: 44, extra: 28 };                       // 段のあいだ（矢印の見える長さ）・広げる上限
  const GAP_X = { min: 56, loop: 40 };                        // 出口までの横のあいだ・戻りの線の列からの距離（と戻りの線どうしのあいだ）
  const SHIFT = 14;                                           // 同じ側の戻りの線が 1 つの箱を共有するときの、つなぐ所のずらし px
  // 線の横の札（lib の SIDE_LABEL: 字 24px・縁取り 8・高さ 32・線から 26px）・札と箱のあいだ・矢印で線が縮む分・英大文字の余裕
  const LABEL = { clear: 8, arrow: 14, slack: 2, gap: 10 };   // gap: 線の端と箱のすき間（lib の GAP）
  const NOTE = { size: 24, h: 36, gap: 16, slack: 4, after: 0.15 }; // 注記（箱の外の等幅の字）: 字・高さ・箱とのあいだ・幅の余裕・出る遅れ（秒）
  const BEAT = { node: 0.4, start: 0.6, run: 0.8, wave: 1.0 };
  const HALF = 0.6;                                           // 半角の字の幅の見積もり（字。units の 0.5 より実際は広い。check で「3 回目？」が 1px 足りなかった）
  const FIT = { diamond: 2, circle: Math.SQRT2 };             // 形の外の幅が、字を置ける内側の何倍か（lib.js の innerRect と同じ）
  const TYPES = ['process', 'start', 'end', 'decision'], NODE_KEYS = ['label', 'sub', 'note', 'type', 'yes'];
  const LOOP_KEYS = ['from', 'to', 'label', 'side'], EXIT_KEYS = ['from', 'label', 'box', 'type'], SIDES = ['left', 'right'];
  const even = v => Math.ceil(v / 2) * 2;
  const sum = a => a.reduce((x, y) => x + y, 0);
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const keysOk = (o, keys, where, ctx) => Object.keys(o).forEach(k => { if (!keys.includes(k)) ctx.fail(`${where} の知らない項目「${k}」（${keys.join('・')}）`); });
  const halves = s => Array.from(String(s || '')).filter(ch => ch.codePointAt(0) <= 0x7e).length;
  // 線の横の札・注記の大きさ（lib は実行のときに読む）
  const side = () => global.EP.lib.SIDE_LABEL;
  const labelW = (s, ctx) => Math.ceil((ctx.units(s) + halves(s) * (HALF - 0.5)) * side().size) + side().pad + LABEL.slack;
  const noteW = s => Math.ceil(global.EP.lib.monoUnits(s) * NOTE.size) + NOTE.slack;
  // yes の札のある段のあいだ: 札（高さ 32）が上の箱（厚みを含む）と下の箱から 8px 離れ、札の真ん中が線の上にある長さ（+8 は札の真ん中を線の端より手前にする分）
  const yesGap = ctx => side().h + 2 * LABEL.clear + ctx.depth + LABEL.clear;

  // ---------------------------------------------------------------- データの検証
  function readNodes(fig, ctx) {
    if (!Array.isArray(fig.nodes) || fig.nodes.length < 2) ctx.fail(`nodes（箱の配列。上から順に 2〜${MAX.nodes} 個）が要る`);
    if (fig.nodes.length > MAX.nodes) ctx.fail(`nodes は ${MAX.nodes} 個まで（${fig.nodes.length} 個ある。長い流れは 2 つの図に分ける）`);
    return fig.nodes.map((b, i) => {
      if (!isObj(b)) ctx.fail(`nodes[${i}] は { label, sub, note, type, yes }`);
      keysOk(b, NODE_KEYS, `nodes[${i}]`, ctx);
      if (typeof b.label !== 'string' || !b.label) ctx.fail(`nodes[${i}] に label（箱の字）が要る`);
      const type = b.type == null ? 'process' : b.type;
      if (!TYPES.includes(type)) ctx.fail(`nodes[${i}] の type「${type}」は無い（${TYPES.join('・')}）`);
      if (b.yes != null && type !== 'decision') ctx.fail(`nodes[${i}]: yes（下の箱への線の札）は判断（type: 'decision'）だけ`);
      if (b.yes != null && (typeof b.yes !== 'string' || !b.yes)) ctx.fail(`nodes[${i}]: yes は文字`);
      if (b.sub != null && typeof b.sub !== 'string') ctx.fail(`nodes[${i}]: sub（箱の中の小さい字）は文字（「${b.sub}」）`);
      if (b.note != null && (typeof b.note !== 'string' || !b.note)) ctx.fail(`nodes[${i}]: note（箱の外の注記）は文字（「${b.note}」）`);
      return { k: `${i + 1}`, label: b.label, sub: b.sub, note: b.note, type, yes: b.yes };
    });
  }
  const numOk = (v, n) => Number.isInteger(v) && v >= 1 && v <= n;
  function readExits(fig, n, ctx) {
    if (fig.exit == null) return [];
    const list = Array.isArray(fig.exit) ? fig.exit : [fig.exit];
    ctx.limit('exit', list, MAX.exit);
    const exits = list.map((x, i) => {
      if (!isObj(x)) ctx.fail(`exit[${i}] は { from, label, box, type }`);
      keysOk(x, EXIT_KEYS, `exit[${i}]`, ctx);
      if (!numOk(x.from, n)) ctx.fail(`exit[${i}] の from は nodes の番号（1〜${n}。${JSON.stringify(x.from)}）`);
      const box = ctx.text(x.box);
      if (!box || !box.label) ctx.fail(`exit[${i}] に box（出口の箱の字。文字か { label, sub }）が要る`);
      if (box.sub != null && typeof box.sub !== 'string') ctx.fail(`exit[${i}] の box の sub（小さい字）は文字（「${box.sub}」）`);
      if (x.type != null && x.type !== 'end' && x.type !== 'process') ctx.fail(`exit[${i}] の type は end か process（${JSON.stringify(x.type)}）`);
      if (x.label != null && (typeof x.label !== 'string' || !x.label)) ctx.fail(`exit[${i}] の label（線の札）は文字`);
      return { from: x.from, label: x.label, box, type: x.type === 'end' ? 'end' : 'process' };
    });
    exits.forEach((x, i) => { if (exits.findIndex(y => y.from === x.from) !== i) ctx.fail(`exit の from ${x.from} が 2 つある（出口は 1 つの箱から 1 つ）`); });
    return exits;
  }
  // 2 本の戻りの線の範囲（to〜from の段）が一部だけ重なる（片方がもう片方を中に含まない）。同じ側に回すと、外の線の横の部分が内の線を横切る
  const partly = (a, b) => (a.to < b.to && b.to < a.from && a.from < b.from) || (b.to < a.to && a.to < b.from && b.from < a.from);
  function readLoop(l, i, n, ctx) {
    if (!isObj(l)) ctx.fail(`loops[${i}] は { from, to, label, side }`);
    keysOk(l, LOOP_KEYS, `loops[${i}]`, ctx);
    ['from', 'to'].forEach(k => { if (!numOk(l[k], n)) ctx.fail(`loops[${i}] の ${k} は nodes の番号（1〜${n}。${JSON.stringify(l[k])}）`); });
    if (l.to >= l.from) ctx.fail(`loops[${i}]: to は from より上（to < from。${l.from} → ${l.to}）`);
    if (l.side != null && !SIDES.includes(l.side)) ctx.fail(`loops[${i}] の side は left か right（${JSON.stringify(l.side)}）`);
    if (l.label != null && (typeof l.label !== 'string' || !l.label)) ctx.fail(`loops[${i}] の label（線の札）は文字`);
    return { i, from: l.from, to: l.to, label: l.label, side: l.side || null };
  }
  // 戻りの線の側: 書いた side か、左・右と交互（右に回すと出口の段をまたぐときは左）。同じ側で範囲が一部だけ重なる線があれば反対の側へ
  function readLoops(fig, n, exits, ctx) {
    if (fig.loops == null) return [];
    if (!Array.isArray(fig.loops)) ctx.fail('loops は配列（[{ from, to, label, side }]）');
    if (fig.loops.length > MAX.loops) ctx.fail(`loops は ${MAX.loops} 本まで（${fig.loops.length} 本ある）`);
    const crossesExit = l => exits.some(x => x.from >= l.to && x.from <= l.from);
    const loops = fig.loops.map((l, i) => readLoop(l, i, n, ctx));
    // 戻りの線の名前は <from>-<to>。同じ from・to の 2 本は同じ名前になり、同じ所を通る
    loops.forEach((l, k) => { if (loops.findIndex(o => o.from === l.from && o.to === l.to) !== k) ctx.fail(`loops[${l.i}]: ${l.from} → ${l.to} の戻りの線が 2 本ある（1 本にする）`); });
    loops.forEach(l => { if (l.side === 'right' && crossesExit(l)) ctx.fail(`loops[${l.i}] を右に回すと、出口（右）の線と交わる（side: 'left' にする）`); });
    const fixed = loops.filter(l => l.side);
    fixed.forEach((a, k) => fixed.slice(k + 1).forEach(b => {
      if (a.side === b.side && partly(a, b)) ctx.fail(`loops[${a.i}] と loops[${b.i}] は同じ側（${a.side}）で、範囲が一部だけ重なる（外の線が内の線を横切る。side を分ける）`);
    }));
    const sides = loops.map(l => l.side);
    let turn = 0;
    loops.forEach((l, k) => {
      if (sides[k]) return;
      const want = turn++ % 2 === 1 ? ['right', 'left'] : ['left', 'right'];
      const ok = s => (s !== 'right' || !crossesExit(l)) && !loops.some((o, j) => sides[j] === s && partly(o, l));
      sides[k] = want.find(ok);
      if (!sides[k]) ctx.fail(`loops[${l.i}]（${l.from} → ${l.to}）は、左右どちらに回しても、ほかの戻りの線と範囲が一部だけ重なる（範囲を入れ子にするか、線を減らす）`);
    });
    return loops.map((l, k) => ({ from: l.from, to: l.to, label: l.label, side: sides[k] }));
  }
  // フローチャートの記法: 開始は先頭だけ（戻る先にしない）・終わりは最後だけ（線を出さない）・判断は 2 本以上出す・分かれるのは判断だけ
  // （処理から 2 本出すと、trace は下の線しか選べず〈choose は判断だけ〉、もう 1 本をたどる手段が無い）
  function checkNotation(d, fig, ctx) {
    const n = d.nodes.length, outs = k => (k < n ? 1 : 0) + d.exits.filter(x => x.from === k).length + d.loops.filter(l => l.from === k).length;
    d.nodes.forEach((nd, i) => {
      const k = i + 1, c = outs(k);
      if (nd.type === 'start' && k !== 1) ctx.fail(`nodes[${i}]: 開始（type: 'start'）は最初の箱だけ（「${nd.label}」は ${k} 番目）`);
      if (nd.type === 'end' && k !== n) ctx.fail(`nodes[${i}]: 終わり（type: 'end'）は最後の箱だけ（途中に置くと、次の箱への線が出る。途中で終えるときは exit の type: 'end'）`);
      if (nd.type === 'end' && c > 0) ctx.fail(`nodes[${i}]: 終わり（type: 'end'）から線は出さない（loops・exit の from にしない）`);
      if (nd.type === 'decision' && c < 2) ctx.fail(`nodes[${i}]: 判断（decision）「${nd.label}」からは線を 2 本以上出す（下・出口・戻りの合計が ${c} 本。分かれないなら type を省いて処理の箱にする）`);
      if ((nd.type === 'process' || nd.type === 'start') && c > 1) ctx.fail(`nodes[${i}]: 「${nd.label}」から線が ${c} 本出る。分かれるのは判断（type: 'decision'）だけ（その箱を判断にするか、線を減らす）`);
    });
    (fig.loops || []).forEach((l, i) => { if (d.nodes[l.to - 1].type === 'start') ctx.fail(`loops[${i}]: 開始（type: 'start'）へは戻さない（to を ${l.to} にしない。戻る先は開始の次の箱から）`); });
  }
  // 注記の側: 箱の左（元の絵）。その段を左の戻りの線が通るとき（縦の部分か、出入りする横の部分がある）は右。右にも出口か戻りの線があれば止める
  function noteSides(d, ctx) {
    const through = (k, s) => d.loops.some(l => l.side === s && l.to <= k && k <= l.from);
    d.nodes.forEach((nd, i) => {
      if (!nd.note) return;
      const k = i + 1;
      if (!through(k, 'left')) { nd.noteSide = 'left'; return; }
      const exit = d.exits.some(x => x.from === k);
      if (exit || through(k, 'right')) ctx.fail(`nodes[${i}]: note を置く場所が無い（左に戻りの線、右に${exit ? '出口' : '戻りの線'}がある。note を省くか、戻りの線の side を変える）`);
      nd.noteSide = 'right';
    });
  }
  function read(fig, ctx) {
    const nodes = readNodes(fig, ctx), exits = readExits(fig, nodes.length, ctx);
    const d = { nodes, exits, loops: readLoops(fig, nodes.length, exits, ctx) };
    checkNotation(d, fig, ctx);
    noteSides(d, ctx);
    return d;
  }

  // ---------------------------------------------------------------- 大きさと並べ方
  // 半角の字の分だけ広げる幅（形の中は内側の四角で測るので、形の倍率をかける）
  const halfExtra = (label, k) => Math.ceil(halves(label) * (HALF - 0.5) * SIZE.box * k);
  function sizeOf(label, sub, type, ctx) {
    if (type === 'decision') {
      const s = ctx.need({ label, sub, size: SIZE.box, shape: 'diamond', check: false });
      return { w: even(Math.max(MIN.boxW, s.w + halfExtra(label, FIT.diamond))), h: even(Math.max(MIN.diaH, s.h)) };
    }
    if (type === 'start' || type === 'end') {
      const s = ctx.need({ label, sub, size: SIZE.box, shape: 'circle', check: type === 'start' });
      return { w: even(s.w + halfExtra(label, FIT.circle)), h: even(s.h) };
    }
    const s = ctx.need({ label, sub, size: SIZE.box });
    return { w: even(Math.max(MIN.boxW, s.w + halfExtra(label, 1))), h: even(Math.max(MIN.boxH, s.h)) };
  }
  // 処理・開始・終わりの箱は、そのなかでいちばん広い幅にそろえる（1 本の背骨に見せる。元の絵）。ひし形は max（そろえた幅, 要る幅）
  function sizesOf(d, ctx) {
    const size = Object.create(null);
    d.nodes.forEach(nd => { size[nd.k] = sizeOf(nd.label, nd.sub, nd.type, ctx); });
    const common = Math.max(...d.nodes.filter(nd => nd.type !== 'decision').map(nd => size[nd.k].w), 0);
    d.nodes.forEach(nd => { size[nd.k] = { ...size[nd.k], w: Math.max(size[nd.k].w, common) }; });
    d.exits.forEach(x => { size[`${x.from}.exit`] = sizeOf(x.box.label, x.box.sub, x.type, ctx); });
    return size;
  }
  // 段: 高さは箱と出口の高いほう。段のあいだは矢印の見える長さ（yes の札のある段は札の分。yesGap）。余りは上限まで広げ、縦の真ん中にそろえる
  function rowsY(d, ctx, size) {
    const A = ctx.area, n = d.nodes.length;
    const H = d.nodes.map((nd, i) => Math.max(size[nd.k].h, ...d.exits.filter(x => x.from === i + 1).map(x => size[`${x.from}.exit`].h)));
    const need = d.nodes.slice(0, -1).map(nd => (nd.yes ? yesGap(ctx) : GAP_Y.min));
    const total = sum(H) + sum(need) + ctx.depth;
    if (total > A.h) ctx.fail(`置き場所に入らない（高さ。箱 ${n} 個に約 ${total}px 要る / area の高さ ${A.h}px）`);
    const each = need.length ? Math.min(GAP_Y.extra, Math.floor((A.h - total) / need.length)) : 0;
    const gaps = need.map(g => g + each), used = sum(H) + sum(gaps) + ctx.depth;
    const y0 = A.y + Math.floor((A.h - used) / 2);
    return H.map((h, i) => y0 + sum(H.slice(0, i)) + sum(gaps.slice(0, i)) + h / 2);
  }
  // 同じ側の戻りの線が 1 つの箱を共有するとき、つなぐ所を上下にずらす（同じ点に 2 本つながらない）。上から順に:
  // その箱から出る線（上へ戻る。内の線ほど上）→ その箱へ入る線（下から来る。外の線ほど上）。この順なら横の部分がほかの線の縦の部分を横切らない
  function loopShifts(d) {
    const span = l => l.from - l.to, out = d.loops.map(() => ({ from: 0, to: 0 }));
    d.nodes.forEach((_, i) => ['left', 'right'].forEach(side => {
      const k = i + 1, on = d.loops.map((l, j) => ({ l, j })).filter(x => x.l.side === side);
      const leave = on.filter(x => x.l.from === k).sort((a, b) => span(a.l) - span(b.l)).map(x => ({ j: x.j, end: 'from' }));
      const enter = on.filter(x => x.l.to === k).sort((a, b) => span(b.l) - span(a.l)).map(x => ({ j: x.j, end: 'to' }));
      const all = leave.concat(enter);
      all.forEach((x, m) => { out[x.j][x.end] = all.length > 1 ? (m - (all.length - 1) / 2) * SHIFT : 0; });
    }));
    return out;
  }
  // 戻りの線の通り道（列の左右。base は列の端から最初の線まで）。同じ側は短いほうを内へ。札は線の外側（線から 26px）にあるので、
  // 次の線は札の外へ 8px（と、札の無い線どうしの GAP_X.loop の大きいほう）
  function channels(d, ctx, sd, base) {
    const ls = d.loops.map((l, i) => ({ ...l, i })).filter(l => l.side === sd).sort((a, b) => (a.from - a.to) - (b.from - b.to) || a.i - b.i);
    let at = base;
    return ls.map(l => {
      const out = l.label ? side().off + labelW(l.label, ctx) : 0;
      const c = { i: l.i, at, reach: at + out };
      at += Math.max(GAP_X.loop, out + LABEL.clear);
      return c;
    });
  }
  // 列の左右に要る幅（列の端から）: 戻りの線と札・注記・出口。右の戻りの線は、yes の札（縦の線の右）の外を通る
  function columnsX(d, ctx, size) {
    const A = ctx.area, colW = Math.max(...d.nodes.map(nd => size[nd.k].w)), half = colW / 2;
    const yesOut = Math.max(0, ...d.nodes.filter(nd => nd.yes).map(nd => side().off + labelW(nd.yes, ctx) + LABEL.clear - half - ctx.depth));
    const L = channels(d, ctx, 'left', GAP_X.loop), R = channels(d, ctx, 'right', Math.max(GAP_X.loop, yesOut));
    const exitGap = Math.max(GAP_X.min, ...d.exits.filter(x => x.label).map(x => labelW(x.label, ctx) + 2 * (LABEL.clear + ctx.depth) + LABEL.arrow));
    const exitW = Math.max(0, ...d.exits.map(x => size[`${x.from}.exit`].w));
    const notes = sd => d.nodes.filter(nd => nd.noteSide === sd).map(nd => size[nd.k].w / 2 + NOTE.gap + noteW(nd.note) - half + (sd === 'right' ? ctx.depth : 0));
    const leftW = Math.max(0, ...L.map(c => c.reach), ...notes('left'));
    const rightW = Math.max(ctx.depth + Math.max(0, ...R.map(c => c.reach)), d.exits.length ? exitGap + exitW + ctx.depth : 0, ...notes('right'));
    const total = leftW + colW + rightW;
    if (total > A.w) ctx.fail(`置き場所に入らない（幅。字から見積もって約 ${Math.ceil(total)}px 要る / area の幅 ${A.w}px）`);
    const left = Math.round(A.x + (A.w - total) / 2 + leftW), cx = left + half;
    const ch = Object.create(null);
    L.forEach(c => { ch[c.i] = left - c.at; });
    R.forEach(c => { ch[c.i] = left + colW + ctx.depth + c.at; });
    return { cx, exitX: left + colW + exitGap, ch };
  }

  // ---------------------------------------------------------------- 箱と線を作る
  function boxOf(id, label, sub, type, s, cx, cy) {
    const b = { id, kind: 'box', x: cx - s.w / 2, y: cy - s.h / 2, w: s.w, h: s.h, label, sub, size: SIZE.box };
    if (type === 'decision') return { ...b, shape: 'diamond' };
    if (type === 'start') return { ...b, shape: 'circle' };
    if (type === 'end') return { ...b, shape: 'circle', thick: true };
    return b;
  }
  // 注記: 箱の左に右寄せ（左の戻りの線が通る段は右に左寄せ）。灰の等幅の字（元の絵の take_next_work）
  function noteOf(nd, box, ctx) {
    const w = noteW(nd.note), left = nd.noteSide === 'left';
    const x = left ? box.x - NOTE.gap - w : box.x + box.w + ctx.depth + NOTE.gap;
    return { id: `${nd.k}.note`, kind: 'text', x, y: box.y + box.h / 2 - NOTE.h / 2, w, h: NOTE.h, label: nd.note,
      size: NOTE.size, weight: 600, font: 'mono', tone: 'muted', align: left ? 'right' : 'left' };
  }
  // yes の線（下の箱への縦の線）: 札を線の右に置き、札の真ん中を「上の箱（厚みを含む）と下の箱のあいだの真ん中」にする。
  // 線の真ん中は矢印の分だけ上の箱に寄るので、線を折れ点で 2 つに分け（まっすぐのまま）、札は下の区間（labelSeg 1）の真ん中に置く
  function yesEdge(e, A, B, ctx) {
    const top = A.y + A.h + LABEL.gap, end = B.y - LABEL.gap - LABEL.arrow, c = (A.y + A.h + ctx.depth + B.y) / 2, cx = A.x + A.w / 2;
    const split = Math.max(top + 1, Math.min(end - 1, 2 * c - end));
    return { ...e, via: [[cx, split]], labelPos: 'right', labelSeg: 1 };
  }
  function edgesOf(d, X, cy, by) {
    const lab = (l, more) => (l ? { label: l, ...more } : {}), sh = loopShifts(d);
    const down = d.nodes.slice(1).map((nd, i) => {
      const e = { id: `${i + 1}-${i + 2}`, from: `${i + 1}`, to: nd.k, fromSide: 'b', toSide: 't' };
      return d.nodes[i].yes ? yesEdge({ ...e, label: d.nodes[i].yes }, by[`${i + 1}`], by[nd.k], X.ctx) : e;
    });
    const exits = d.exits.map(x => ({ id: `${x.from}-exit`, from: `${x.from}`, to: `${x.from}.exit`, fromSide: 'r', toSide: 'l', ...lab(x.label, { labelPos: 'above' }) }));
    const loops = d.loops.map((l, i) => {
      const s = l.side === 'left' ? 'l' : 'r';
      return { id: `${l.from}-${l.to}`, from: `${l.from}`, to: `${l.to}`, fromSide: s, toSide: s,
        via: [[X.ch[i], cy[l.from - 1] + sh[i].from], [X.ch[i], cy[l.to - 1] + sh[i].to]], ...lab(l.label, { labelPos: l.side, labelSeg: 1 }) };
    });
    return down.concat(exits, loops);
  }
  function layout(fig, ctx) {
    const d = read(fig, ctx), size = sizesOf(d, ctx);
    const cy = rowsY(d, ctx, size), X = { ...columnsX(d, ctx, size), ctx };
    const boxes = d.nodes.map((nd, i) => boxOf(nd.k, nd.label, nd.sub, nd.type, size[nd.k], X.cx, cy[i]))
      .concat(d.exits.map(x => { const s = size[`${x.from}.exit`]; return boxOf(`${x.from}.exit`, x.box.label, x.box.sub, x.type, s, X.exitX + s.w / 2, cy[x.from - 1]); }));
    const by = Object.fromEntries(boxes.map(b => [b.id, b]));
    const notes = d.nodes.filter(nd => nd.note).map(nd => noteOf(nd, by[nd.k], ctx));
    return { nodes: boxes.concat(notes), edges: edgesOf(d, X, cy, by) };
  }

  // ---------------------------------------------------------------- 決まった動き
  // 上から順に、線が伸びて箱が出る（注記は箱の 0.15 秒あと）。その箱からの出口と戻りの線は、すぐあとに出す
  function reveal(fig, parts, opt, ctx) {
    const d = read(fig, ctx), beats = [];
    d.nodes.forEach((nd, i) => {
      const at = i === 0 ? 0 : 0.3, note = nd.note ? [{ do: 'pop', on: `${nd.k}.note`, at: at + NOTE.after }] : [];
      const grow = i === 0 ? [] : [{ do: 'grow', on: `${i}-${i + 1}`, dur: 0.45 }];
      beats.push({ items: grow.concat([{ do: 'pop', on: nd.k, at }], note), gap: BEAT.node });
      d.exits.filter(x => x.from === i + 1).forEach(x => beats.push({ items: [{ do: 'grow', on: `${x.from}-exit`, dur: 0.45 }, { do: 'pop', on: `${x.from}.exit`, at: 0.3 }], gap: BEAT.node }));
      d.loops.filter(l => l.from === i + 1).forEach(l => beats.push({ items: [{ do: 'grow', on: `${l.from}-${l.to}`, dur: 0.7 }], gap: BEAT.node + 0.2 }));
    });
    return beats;
  }
  // 印の進み方（拍ごとの「通る線」と「着く箱」）。判断は 1 本（choose か先頭）、ほかの箱も 1 本（下が先）。前に通った箱・to・行き止まりで止まる
  function walk(g, from, opt) {
    const waves = [], stops = new Set(), seen = new Set([from]);
    let at = from;
    for (let k = 0; k < g.limit && at; k++) {
      const outs = g.outs[at] || [];
      if ((at === opt.to && k > 0) || !outs.length) { stops.add(at); break; }
      const m = (g.kind[at] === 'decision' && outs.find(o => o.to === opt.choose[at])) || outs[0];
      waves.push({ moves: [m], arrive: [m.to] });
      if (seen.has(m.to)) { stops.add(m.to); break; }
      seen.add(m.to);
      at = m.to;
    }
    return { waves, stops };
  }
  function graphOf(d) {
    const kind = Object.create(null), outs = Object.create(null);
    const add = (a, b, edge, label) => { (outs[a] = outs[a] || []).push({ edge, to: b, label: !!label }); };
    d.nodes.forEach(nd => { kind[nd.k] = nd.type; });
    d.exits.forEach(x => { kind[`${x.from}.exit`] = x.type; });
    d.nodes.slice(1).forEach((nd, i) => add(`${i + 1}`, nd.k, `${i + 1}-${i + 2}`, d.nodes[i].yes));
    d.exits.forEach(x => add(`${x.from}`, `${x.from}.exit`, `${x.from}-exit`, x.label));
    d.loops.forEach(l => add(`${l.from}`, `${l.to}`, `${l.from}-${l.to}`, l.label));
    return { kind, outs, limit: (d.nodes.length + d.exits.length) * 2 + 2 };
  }
  function traceOpt(opt, g, ctx) {
    const names = Object.keys(g.kind);
    const name = (k, v) => { const id = ctx.local(String(v)); if (!g.kind[id]) ctx.fail(`trace の ${k}「${v}」は箱の名前（${names.map(x => `${ctx.id}.${x}`).join('・')}）`); return id; };
    const from = opt.from != null ? name('from', opt.from) : '1', to = opt.to != null ? name('to', opt.to) : null, choose = Object.create(null);
    if (opt.choose != null && !isObj(opt.choose)) ctx.fail('trace の choose は { 判断の名前: 次の箱の名前 }');
    Object.entries(opt.choose || {}).forEach(([k, v]) => {
      const a = name('choose', k), b = name('choose', v);
      if (g.kind[a] !== 'decision') ctx.fail(`trace の choose の「${k}」は判断（ひし形）ではない`);
      if (!(g.outs[a] || []).some(o => o.to === b)) ctx.fail(`trace の choose: ${k} から ${v} へは線が無い（${(g.outs[a] || []).map(o => `${ctx.id}.${o.to}`).join('・')}）`);
      choose[a] = b;
    });
    return { from, to, choose };
  }
  // trace の札（既定はアイコン arrow）。text・icon は空でない文字（数などを黙って札にしない）
  function token(opt, ctx) {
    ['text', 'icon'].forEach(k => { if (opt[k] != null && (typeof opt[k] !== 'string' || !opt[k])) ctx.fail(`trace の ${k}（札の${k === 'text' ? '字' : 'アイコンの名前'}）は文字（「${opt[k]}」）`); });
    return { tone: 'lime', ...(opt.text ? { text: opt.text } : {}), ...(opt.icon || !opt.text ? { icon: opt.icon || 'arrow' } : {}) };
  }
  // 上から: 印が線を進み、着いた箱で波紋。通った箱は done、止まった所は active（1 つの名前の状態は最後に着いたときに 1 回だけ切り替える）
  function trace(fig, parts, opt, ctx) {
    const tok = token(opt, ctx), d = read(fig, ctx), g = graphOf(d), o = traceOpt(opt, g, ctx);
    const { waves, stops } = walk(g, o.from, o);
    const last = Object.create(null);
    waves.forEach((w, k) => w.arrive.forEach(n => { last[n] = k; }));
    const stateOf = n => (stops.has(n) ? 'active' : g.kind[n] === 'decision' ? null : 'done');
    const setAt = (id, k, at) => (last[id] === k && stateOf(id) ? [{ do: 'set', on: id, to: stateOf(id), at }] : []);
    ctx.fitPacket(parts, waves.flatMap(w => w.moves.map(m => m.edge)), tok, { ease: 'out' });
    const first = { items: [{ do: 'ripple', on: o.from }].concat(last[o.from] == null && stateOf(o.from) ? [{ do: 'set', on: o.from, to: stateOf(o.from), at: 0.4 }] : []), gap: BEAT.start };
    // 通った線は全部、印が進み、線は印と一緒に光って伸びる（active のまま残る。札のある線では、印は札の所で消える〈engine〉）
    const run = m => [{ do: 'packet', on: m.edge, dur: BEAT.run, ease: 'out', ...tok }, { do: 'grow', on: m.edge, dur: BEAT.run, ease: 'out' }, { do: 'set', on: m.edge, to: 'active' }];
    return [first].concat(waves.map((w, k) => ({
      items: w.moves.flatMap(run).concat(w.arrive.flatMap(n => [{ do: 'ripple', on: n, at: BEAT.run }].concat(setAt(n, k, BEAT.run + 0.2)))),
      gap: BEAT.wave,
    })));
  }

  global.EP.figures.register('flowchart', { keys: ['nodes', 'loops', 'exit'], traceKeys: ['from', 'to', 'choose', 'text', 'icon'], layout, reveal, trace });
})(typeof window !== 'undefined' ? window : globalThis);
