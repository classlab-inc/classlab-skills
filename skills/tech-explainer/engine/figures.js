/* 図の型の仕組み（engine/figures.js）。場面の figures: [{ id, type, area, ...データ, edit, omit }] を普通の nodes・edges に置き換え、
 * ステップの motion の { do: 'reveal' | 'trace', on: <図の id> } を、今の pop・grow・packet・ripple を時刻つきで並べたもの（と set・delay）に置き換える。
 * 置き換えたあとは今の箱・線と同じ（名前は <図の id>.<名前>）。今の検査（はみ出し・余白・重なり・線の横切り）がそのまま効き、時刻だけで決まる。
 * engine.js の normalizeScene が最初に呼ぶので、build（検証）と engine（描画）で同じ結果になる。figures も reveal・trace も無い場面はそのまま返す。
 * 型の約束（layout・reveal・trace の受け取るもの・返すもの・名前・エラー）は engine/figures/README.md。型は engine/figures/<型>.js に置くだけで読まれる。
 * 図の大きさ（size: 'auto' 既定・'fixed'・倍率）: 型は基準の大きさで並べ、ここが layout のすぐあとに engine/figsize.js で一律に大きくする
 * （area を 1/k に縮めて並べ直し、k 倍にする。edit・omit・reveal・trace は大きくしたあとの形に当たる。trace の札〈packet〉の字も同じ倍率）。
 */
(function (global) {
  'use strict';
  const LIB = global.EP.lib, ND = global.EP.nodes, FS = global.EP.figsize;
  const TYPES = Object.create(null); // 名前の辞書は元（prototype）を持たない（id や type に constructor と書かれても取り違えない）
  const COMMON_KEYS = ['id', 'type', 'area', 'size', 'edit', 'omit'];
  const MACROS = ['reveal', 'trace'];
  const MACRO_KEYS = ['do', 'on', 'at'];
  const DEFAULT_AREA = [100, 270, 1720, 600]; // 既定の置き場所（ステージから見出し・字幕・厚みの分を空けたところ）
  const BEAT_GAP = 0.45;                      // 決まった動きの 1 拍の既定の長さ（秒）。型は拍ごとに gap で変えられる
  const FIG_ID = /^[^\s.+]+$/;                // 図の id（点・空白・+ を含まない）
  const NAME = /^[^\s+]+$/;                   // 型の中の名前（点で区切ってよい。空白・+ を含まない）
  const SHOW_NAMES = 14;                      // エラーの文に並べる名前の数
  const ELABEL = { size: 21, pad: 32, h: 38 };   // 線の札の大きさの見積もり（engine.css の .elabel: 字 21px・左右の余白と縁 32px・高さ 38px）
  const SAMPLE = 4;                              // 線の上をなぞる間隔 px（inspect の線の横切りと同じ）
  // trace の札の大きさは lib.js の packetDims（engine.css の .pkt: 高さ 44px・アイコンだけで 44px 四方・字 24px＋余白と縁 36px・
  // 字とアイコンならアイコンの分 32px。図を大きくした札は size の比で）。check が撮る動きの途中（1/3・2/3）と、札と箱のあいだの許し（inspect の重なりと同じ 2px）
  const PKT = { at: [1 / 3, 2 / 3], tol: 2 };
  const round3 = x => Math.round(x * 1000) / 1000;
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const isMacro = m => isObj(m) && MACROS.includes(m.do);
  const isBox = n => [n.x, n.y, n.w, n.h].every(v => typeof v === 'number');
  const ownedBy = figId => n => typeof n.id === 'string' && n.id.startsWith(`${figId}.`); // その図の箱か（名前が <図の id>. で始まる）
  const NO_ROOM = '置き場所に入らない';         // 置き場所の見張りの文（型の README の約束。倍率の数のエラーで直し方を「area を広げる」にする目印）

  class FigureError extends Error {
    constructor(errors) { super(errors.join('\n')); this.name = 'FigureError'; this.errors = errors; }
  }
  // 1 つの図（か 1 つの決まった動き）を止める。expand が受け取り、ほかの図の分と合わせて FigureError にする
  class Stop extends Error {
    constructor(list) { super(list.join('\n')); this.list = list; }
  }

  function register(type, def) {
    if (!/^[a-z][a-z0-9-]*$/.test(type)) throw new Error(`図の型の名前「${type}」は英小文字・数字・- で書く`);
    if (!def || typeof def.layout !== 'function') throw new Error(`図の型 ${type}: layout(fig, ctx) が要る`);
    if (TYPES[type]) throw new Error(`図の型 ${type} が 2 回登録された（engine/figures/ に同じ型のファイルが 2 つある）`);
    TYPES[type] = def;
  }
  const types = () => Object.keys(TYPES).sort();

  // ---------------------------------------------------------------- 置き換え（入口）
  function expand(raw, file, env) {
    const steps = Array.isArray(raw.steps) ? raw.steps : [];
    if (raw.figures == null && !steps.some(s => s && Array.isArray(s.motion) && s.motion.some(isMacro))) return raw;
    return expandWith(raw, file, env, chooseSizes(raw, file, env));
  }
  // plans: 図の id → { k（倍率）, room（倍率の数が入らないときの、入る最大の倍率）}。書いていない図は基準の大きさ
  function expandWith(raw, file, env, plans) {
    const steps = Array.isArray(raw.steps) ? raw.steps : [];
    const errors = [];
    const figs = buildAll(raw.figures, file, env, errors, plans);
    if (errors.length) throw new FigureError(errors);
    const grown = new Set(); // reveal で伸ばす線（最初は出さない）
    const shown = Object.create(null); // 図ごとに、前のステップまでの reveal で出した箱と伸ばした線（型の中の名前。only の線の見分けと出し直さない見張りに使う。自分で消したものは外す）
    const outSteps = steps.map((s, i) => forgetGone(expandStep(s, i, figs, file, errors, grown, shown), shown));
    const nodes = figs.list.flatMap(f => f.nodes);
    const edges = figs.list.flatMap(f => f.edges).map(e => (grown.has(e.id) && e.hidden === undefined ? { ...e, hidden: true } : e));
    // 線の札の見張りは、ステップを置き換えたあと（reveal で伸ばす線は最初は隠れる・set で出し消しする）の見え方で見る
    figs.list.forEach(f => labelWatch(f, edges, outSteps, env, errors));
    if (errors.length) throw new FigureError(errors);
    return { ...raw, nodes: nodes.concat(raw.nodes || []), edges: edges.concat(raw.edges || []), steps: Array.isArray(raw.steps) ? outSteps : raw.steps };
  }
  function buildAll(figures, file, env, errors, plans) {
    const list = [], byId = Object.create(null);
    if (figures != null && !Array.isArray(figures)) { errors.push(`${file}: figures は配列（[{ id, type, area, ... }]）`); return { list, byId }; }
    (figures || []).forEach((fig, i) => {
      try {
        const f = buildFigure(fig, i, file, env, byId, isObj(fig) && typeof fig.id === 'string' ? plans[fig.id] : undefined);
        list.push(f);
        byId[f.id] = f;
      } catch (e) {
        if (!(e instanceof Stop)) throw e;
        errors.push(...e.list);
      }
    });
    return { list, byId };
  }

  // ---------------------------------------------------------------- 図 1 つ: 検証 → 並べる → 名前 → omit → edit
  function buildFigure(fig, i, file, env, byId, plan) {
    if (!isObj(fig)) throw new Stop([`${file}: figures[${i}] は { id, type, area, ... } と書く`]);
    const tag = `${file}: 図 ${fig.id || `#${i + 1}`}（${fig.type || '?'}）: `;
    const bad = [];
    const say = m => bad.push(tag + m);
    if (typeof fig.id !== 'string' || !FIG_ID.test(fig.id)) say('id（図の名前。点・空白を含まない文字）が要る');
    else if (byId[fig.id]) say(`id「${fig.id}」が重なる（図の id は場面の中で 1 つずつ）`);
    const def = TYPES[fig.type];
    if (!def) say(`type「${fig.type}」という型は無い（${types().join('・') || 'なし'}）`);
    else unknownKeys(fig, COMMON_KEYS.concat(def.keys || []), say);
    const area = readArea(fig.area, env, say);
    const spec = FS.read(fig.size);
    if (!spec) say(`size は 'auto'（既定。area に入る大きさまで大きくする）・'fixed'（型の並べたまま）・倍率の数（1 以上）（「${JSON.stringify(fig.size)}」）`);
    if (bad.length) throw new Stop(bad);
    const ctx0 = makeCtx(fig, area, env, tag);
    const laid = checkParts(callType(() => def.layout(fig, ctx0), tag, 'layout'), tag);
    // local: 型が並べたまま（基準の大きさ。reveal・trace に渡す。型が自分の定数で場所を見分けても合うように）。nodes・edges は大きくしたもの
    const { k, local, ctx } = grow({ def, fig, env, tag, area, laid, ctx: ctx0 }, plan);
    const omitted = applyOmit(prefixParts(FS.apply(local, k, area), fig.id), fig.omit, say);
    const parts = applyEdit(omitted, fig.edit, say);
    if (bad.length) throw new Stop(bad);
    return { id: fig.id, fig, def, ctx, tag, local, k, area, nodes: parts.nodes, edges: parts.edges, gone: omitted.gone };
  }
  // 型が基準の大きさで並べたものを、決めた倍率 k で大きくする（engine/figsize.js）: area を 1/k に縮めた置き場所で型の layout を
  // 呼び直し（入らなければ型が止める）、外形がはみ出さなければ k 倍にする。trace・reveal には並べ直した置き場所の ctx を渡す
  // （型の中で置き場所から計算し直すものが、並べた箱とずれない）。倍率の数が入らないときは、止まった見張り（why）と直し方（fix）を添えて止める
  function grow(F, plan) {
    if (plan && plan.room != null) throw new Stop([`${F.tag}size ${plan.k} では${plan.why}。入るのは約 ${plan.room.toFixed(2)} 倍まで（size を小さくするか、${plan.fix}）`]);
    const k = plan ? plan.k : 1;
    if (!(k > 1)) return { k: 1, local: F.laid, ctx: F.ctx };
    // 縮めた置き場所 area / k で並べ直す（並べた結果は基準の大きさ。buildFigure が k 倍にする）
    const c = makeCtx(F.fig, FS.shrink(F.area, k), F.env, F.tag);
    const parts = checkParts(callType(() => F.def.layout(F.fig, c), F.tag, 'layout'), F.tag);
    if (!FS.fitsIn(F.laid, parts, F.area, k, F.ctx.depth)) throw new Stop([`${F.tag}${NO_ROOM}（外形が置き場所からはみ出す）`]);
    return { k, local: parts, ctx: c };
  }
  // 図ごとの倍率を決める（size: 'fixed' と 1 は決めない）。その図だけの場面（ほかの図の決まった動きを外す）を倍率 k で置き換えて、
  // エラーが出ない k だけを使う（型が縮めた置き場所に入らない・外形がはみ出す・trace の札が線に収まらない・線の札が近い・ほかの箱に近づく、のどれかの k は使わない。
  // 線の端のすき間〈10px〉や矢印は大きくしないので、札の見張りは倍率ごとに見直す）。auto は上限（figsize.capOf）までで入る最大の k、
  // 倍率の数は、その k で止まるなら入る最大の k と止まった見張りを添えて止める。基準の大きさで止まる図は決めない（本番の置き換えがそのエラーを出す）。
  // 図が 2 つ以上あると、ほかの図を外した場面だけでは大きくした図どうしが重なった（2026-12-10 のレビュー: gitgraph 2 つで fixed は最小すき間 47px、
  // auto は -82px）ので、先に書いた図から順に決め、ほかの図の箱（決めた図は決めた大きさ、まだの図と決めない図は基準の大きさ）にも近づかない
  function chooseSizes(raw, file, env) {
    const plans = Object.create(null), now = Object.create(null); // now: 図の id → 今の箱（場面の中の名前）
    const figs = (Array.isArray(raw.figures) ? raw.figures : []).filter(f => isObj(f) && typeof f.id === 'string' && FIG_ID.test(f.id));
    const bases = figs.map(fig => {
      const r = trySize({ raw, fig, file, env, solo: soloScene(raw, fig) }, 1);
      if (r.out) now[fig.id] = r.out.nodes.filter(n => ownedBy(fig.id)(n) && isBox(n));
      return r.out;
    });
    figs.forEach((fig, i) => {
      const spec = FS.read(fig.size);
      if (!spec || spec.mode === 'fixed' || (spec.mode === 'num' && spec.k === 1) || !bases[i]) return;
      const others = figs.filter(g => g.id !== fig.id).flatMap(g => now[g.id] || []);
      const r = sizeOne({ raw, fig, spec, file, env, base: bases[i], others, solo: soloScene(raw, fig) });
      if (!r) return;
      plans[fig.id] = r.plan;
      if (r.out) now[fig.id] = r.out.nodes.filter(n => ownedBy(fig.id)(n) && isBox(n));
    });
    return plans;
  }
  // 1 つの図の倍率（{ plan, out: その倍率で置き換えた場面 }。決めないなら null）
  function sizeOne(S) {
    const run = k => trySize(S, k).out || null;
    if (S.spec.mode === 'num') {
      const r = trySize(S, S.spec.k);
      if (r.out) return { plan: { k: S.spec.k }, out: r.out };
      return { plan: { k: S.spec.k, room: (FS.search(run, S.spec.k) || { k: 1 }).k, why: r.why, fix: r.fix } };
    }
    const b0 = localParts(S.base, S.fig.id), cap = FS.capOf(b0);
    // auto は、型が area に合わせて決めた形（字の入る広さ・型の keep）を崩す k も使わない（倍率の数は書いた倍率のまま）
    const tag = `${S.file}: 図 ${S.fig.id}（${S.fig.type}）: `;
    const kept = k => { const out = run(k); return out && keepsShape(TYPES[S.fig.type], b0, localParts(out, S.fig.id), S.env, tag) ? out : null; };
    const best = cap > 1 ? FS.search(kept, cap) : null;
    return best ? { plan: { k: best.k }, out: best.r } : null;
  }
  // その図だけの場面を倍率 k で置き換える。入れば { out }、止まれば { why: 止まった見張り, fix: 直し方 }（倍率の数のエラーの文に使う）。
  // 基準（S.base が無いとき）は、ほかの箱に近づくかを見ない
  function trySize(S, k) {
    let out;
    try { out = expandWith(S.solo, S.file, S.env, { [S.fig.id]: { k } }); } catch (e) {
      if (!(e instanceof FigureError)) throw e;
      return stopOf(e.errors[0], S.fig);
    }
    const near = S.base ? nearBox(S.base, out, S.fig.id, S.env, S.others) : null;
    return near ? { why: `箱 ${near.id} に近づく（${near.gap}px。${near.need}px 以上空ける）`, fix: `area か ${near.id} を動かして離す` } : { out };
  }
  // 止まった見張りの文（場面のファイル名・図の id を外す）と直し方。置き場所の見張り（型の並べ方・外形）なら area を広げる
  function stopOf(msg, fig) {
    const head = `図 ${fig.id}（${fig.type}）: `, at = msg.indexOf(head), body = at < 0 ? msg : msg.slice(at + head.length);
    return body.includes(NO_ROOM) ? { why: body, fix: 'area を広げる' } : { why: `ほかの見張りで止まる（${body}）`, fix: 'その文の直し方で直す' };
  }
  // 置き換えた場面から、その図の箱と線を型の中の名前（接頭辞なし）で取り出す（型の keep に渡す形）
  function localParts(out, figId) {
    const p = `${figId}.`, own = x => typeof x.id === 'string' && x.id.startsWith(p);
    const strip = v => (typeof v === 'string' && v.startsWith(p) ? v.slice(p.length) : v);
    return { nodes: out.nodes.filter(own).map(n => ({ ...n, id: strip(n.id) })), edges: out.edges.filter(own).map(e => ({ ...e, id: strip(e.id), from: strip(e.from), to: strip(e.to) })) };
  }
  // 形を保つか（engine/figsize.js）: 字のある箱の字の入る広さと、型の keep の比。型の keep の中の想定外のエラーは、
  // 場面のファイル名と図の id を付けて止める（ここは置き換えの前なので、build が受け取る FigureError にする）
  function keepsShape(def, base, out, env, tag) {
    if (!FS.keepsRoom(base, out, env.MARGIN)) return false;
    try { return FS.keepsRatios(def, base, out); } catch (e) { throw new FigureError([`${tag}型の keep で止まった（${e && e.message}）`]); }
  }
  // 大きくした図が、場面に自分で書いた箱（nodes）と、ほかの図の箱（others）に近づかないか。基準で離れていた組は、箱と箱の決まり（MARGIN.gap）か
  // 基準のすき間の狭いほうより近づけない（area の中の空いた所に自分の箱やほかの図を置いた場面で、図が広がって重ならないように。厚みを含めて見る）。
  // 近づく組があれば { id: 近づかれた箱, gap: すき間 px, need: 要るすき間 px }、無ければ null
  function nearBox(base, out, figId, env, others) {
    const mine = ownedBy(figId), d = env.DEPTH && env.DEPTH.on ? Number(env.DEPTH.size) || 0 : 0;
    const own = base.nodes.filter(n => !mine(n) && isBox(n)).concat(others || []);
    if (!own.length) return null;
    const rect = n => ({ x: n.x, y: n.y, w: n.w + (ND.FRAMELESS.includes(n.kind) ? 0 : d), h: n.h + (ND.FRAMELESS.includes(n.kind) ? 0 : d) });
    const was = Object.create(null);
    base.nodes.filter(n => mine(n) && isBox(n)).forEach(n => { was[n.id] = n; });
    for (const n of out.nodes.filter(x => mine(x) && isBox(x) && was[x.id])) {
      for (const o of own) {
        const g0 = gapOf(rect(was[n.id]), rect(o)), need = Math.min(g0, env.MARGIN.gap), g = gapOf(rect(n), rect(o));
        if (g0 >= 0 && g < need - 0.5) return { id: o.id, gap: Math.round(g), need: Math.floor(need) };
      }
    }
    return null;
  }
  // その図だけの場面（ほかの図を指す決まった動きを外す。ほかの図が無いので「図が無い」にならないように）
  function soloScene(raw, fig) {
    const steps = Array.isArray(raw.steps) ? raw.steps.map(s => (isObj(s) && Array.isArray(s.motion) ? { ...s, motion: s.motion.filter(m => !isMacro(m) || m.on === fig.id) } : s)) : raw.steps;
    return { ...raw, figures: [fig], steps };
  }
  // 大きくした図の trace の札の字の大きさ（基準の図は書かない＝engine.css の 24px）
  const packetSize = f => (f.k > 1 ? Math.floor(LIB.packetDims().size * f.k) : undefined);
  // 型の関数を呼ぶ。型の中の想定外のエラー（TypeError など）も、場面のファイル名と図の id を付けて止める
  function callType(fn, tag, what) { return guard(fn, tag, `型の ${what} `); }
  function guard(fn, tag, what) {
    try { return fn(); } catch (e) {
      if (e instanceof Stop) throw e;
      throw new Stop([`${tag}${what}で止まった（${e && e.message}）`]);
    }
  }
  function unknownKeys(obj, keys, say) {
    Object.keys(obj).forEach(k => { if (!keys.includes(k)) say(`知らない項目「${k}」（使えるのは ${keys.join('・')}）`); });
  }
  function readArea(v, env, say) {
    const a = v == null ? DEFAULT_AREA : v;
    const num = x => typeof x === 'number' && Number.isFinite(x);
    if (!Array.isArray(a) || a.length !== 4 || !a.every(num) || a[2] <= 0 || a[3] <= 0) { say(`area は [x, y, 幅, 高さ]（数 4 つ。「${JSON.stringify(v)}」）`); return null; }
    const S = env.STAGE;
    if (a[0] < S.x0 || a[1] < S.y0 || a[0] + a[2] > S.x1 || a[1] + a[3] > S.y1) {
      say(`area [${a.join(', ')}] がステージ（x ${S.x0}〜${S.x1}・y ${S.y0}〜${S.y1}）からはみ出す`);
    }
    return { x: a[0], y: a[1], w: a[2], h: a[3] };
  }
  // ---------------------------------------------------------------- 線の札の見張り（どの型にも効く。check の「札が重なる」「線が札を横切る」を build で先に止める）
  // 札の場所は engine と同じ lib.js の labelBox（既定は線の真ん中の白い丸札、labelPos・labelSeg を書いた札は線の横）。
  // 大きさは見積もり（on は ELABEL、横の札は lib.js の SIDE_LABEL。labelSize を書いた札〈大きくした図〉は lib.js の labelDims。font: 'mono' の札は等幅で数える）。
  // 札どうしが MARGIN.badge より近い・線がほかの線の札（縁 2px を除く）を通る、を文で返す
  function gapOf(a, b) {
    const dx = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w)), dy = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));
    return dx >= 0 && dy >= 0 ? Math.hypot(dx, dy) : Math.max(dx, dy);
  }
  function passes(pts, r) {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], k = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / SAMPLE));
      for (let j = 0; j <= k; j++) {
        const x = a.x + (b.x - a.x) * j / k, y = a.y + (b.y - a.y) * j / k;
        if (x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) return true;
      }
    }
    return false;
  }
  // together(a, b): 2 本の線が同じ時に見えるか（同じ場所で入れ替えて 1 本ずつ出す札は比べない）
  function labelClashes(parts, M, together) {
    const by = Object.create(null);
    parts.nodes.forEach(n => { by[n.id] = n; });
    const G = parts.edges.map(e => {
      const geo = LIB.edgeGeometry(e, by);
      if (!e.label) return { e, geo, r: null };
      const K = e.labelSize != null || LIB.isSideLabel(e) ? LIB.labelDims(e) : ELABEL;
      return { e, geo, r: LIB.labelBox(geo, e, { w: LIB.labelUnits(e) * K.size + K.pad, h: K.h }) };
    });
    const L = G.filter(g => g.r), out = [], pair = new Set();
    L.forEach((a, i) => L.slice(i + 1).forEach(b => {
      const g = gapOf(a.r, b.r);
      if (g >= M.badge - 0.5 || !together(a.e.id, b.e.id)) return;
      pair.add(`${a.e.id}|${b.e.id}`).add(`${b.e.id}|${a.e.id}`);
      out.push(`線 ${a.e.id} の札「${a.e.label}」と線 ${b.e.id} の札「${b.e.label}」が${g < 0 ? '重なる' : `近い（${Math.round(g)}px。${M.badge}px 以上空ける）`}` +
        '（2 本の線が交わるか並ぶ。箱の順や場所を変えるか、label を片方だけにするか、同じステップで 2 本とも出さない）');
    }));
    G.forEach(({ e, geo }) => L.forEach(o => {
      if (o.e.id === e.id || pair.has(`${e.id}|${o.e.id}`) || !together(e.id, o.e.id)) return;
      const r = { x: o.r.x + 2, y: o.r.y + 2, w: o.r.w - 4, h: o.r.h - 4 };
      if (passes(geo.pts, r)) out.push(`線 ${e.id} が線 ${o.e.id} の札「${o.e.label}」を横切る（2 本の線が交わる。箱の順や場所を変えるか、label を省くか、同じステップで 2 本とも出さない）`);
    }));
    return out;
  }
  // 図 1 つの札の見張り。線は置き換えたあとの形（reveal で伸ばす線は hidden）、見え方は置き換えたあとのステップから。
  // 想定外のエラー（型の返した線の形が違うなど）も、場面のファイル名と図の id を付けて止める
  function labelWatch(f, edges, steps, env, errors) {
    const mine = new Set(f.edges.map(e => e.id)), own = edges.filter(e => mine.has(e.id));
    try {
      const shows = edgeShows(own, steps, env.SKINS || []);
      const together = (a, b) => shows[a].some(k => shows[b].includes(k));
      guard(() => labelClashes({ nodes: f.nodes, edges: own }, env.MARGIN, together), f.tag, '線の札の見張り').forEach(m => errors.push(f.tag + m));
    } catch (e) { if (!(e instanceof Stop)) throw e; errors.push(...e.list); }
  }
  // 線ごとに、見えている姿の番号（0 = 最初の姿、i = ステップ i の終わり。check が撮る姿）の一覧。
  // engine の resolveScene と同じ積み上げ: set の hide で消え、show・状態・redraw で出る（dim はそのまま）。set に無い線の grow で出る
  function edgeShows(edges, steps, skins) {
    const vis = Object.create(null), shows = Object.create(null);
    edges.forEach(e => { vis[e.id] = !e.hidden; shows[e.id] = vis[e.id] ? [0] : []; });
    steps.forEach((s, i) => {
      const set = (s && isObj(s.set)) ? s.set : {};
      Object.entries(set).forEach(([id, v]) => {
        if (!(id in vis)) return;
        String(v == null ? '' : v).split('+').map(x => x.trim()).forEach(x => {
          if (x === 'hide') vis[id] = false;
          else if (x === 'show' || x === 'redraw' || skins.includes(x)) vis[id] = true;
        });
      });
      ((s && Array.isArray(s.motion)) ? s.motion : []).forEach(m => { if (m && m.do === 'grow' && m.on in vis && !(m.on in set)) vis[m.on] = true; });
      Object.keys(vis).forEach(id => { if (vis[id]) shows[id].push(i + 1); });
    });
    return shows;
  }

  // ---------------------------------------------------------------- trace の札が線に収まるか（どの型にも使える。ctx.fitPacket）
  // 札（packet）が check の撮る時刻（動きの 1/3・2/3。ease で進みが変わる）に、箱に重ならないか。重なれば止める（opt: { ease, reverse, fix }）。
  // 見方は check（inspect の動きの途中）と同じ: 箱は外の四角（厚みを含まない）、2px までの重なりは許す。枠（frame・panel）は外す
  function packetW(tok, d) { return tok.text ? LIB.textUnits(tok.text) * d.size + d.pad + (tok.icon ? d.iconW : 0) : d.h; }
  // size: 札の字の大きさ（大きくした図の trace の札。省くと基準の 24px）
  function fitPacket(parts, ids, tok, opt, fail, size) {
    const by = Object.create(null), d = LIB.packetDims(size), w = packetW(tok, d), ease = (opt && opt.ease) || 'inOut';
    parts.nodes.forEach(n => { by[n.id] = n; });
    const hit = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > PKT.tol && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > PKT.tol;
    ids.forEach(id => {
      const e = parts.edges.find(x => x.id === id), geo = LIB.edgeGeometry(e, by);
      PKT.at.forEach(q => {
        const f = LIB.easeBy(ease, q), p = LIB.pointAt(geo.pts, opt && opt.reverse ? 1 - f : f);
        const r = { x: p.x - w / 2, y: p.y - d.h / 2, w, h: d.h };
        const n = parts.nodes.find(x => x.kind !== 'frame' && x.kind !== 'panel' && hit(r, x));
        // 直し方は既定で 3 つ。型が線の長さの上限で止まると分かっているときは opt.fix（効く直し方だけ）に置き換える
        const fix = (opt && opt.fix) || '札の字を短くするか、text を省いてアイコンだけにするか、area を広げる';
        if (n) fail(`trace の札「${tok.text || tok.icon}」（幅 約 ${Math.ceil(w)}px）が線 ${id} に収まらない（動きの途中で ${n.id} に重なる）。${fix}`);
      });
    });
  }

  // 型に渡す道具（README の「ctx」）
  function makeCtx(fig, area, env, tag) {
    const depth = env.DEPTH && env.DEPTH.on ? Number(env.DEPTH.size) || 0 : 0;
    const M = env.MARGIN, prefix = `${fig.id}.`;
    const fail = msg => { throw new Stop([tag + msg]); };
    return {
      id: fig.id, area, depth, margin: M, gap: M.gap + depth, fail, units: LIB.textUnits,
      limit(name, list, max) { const n = Array.isArray(list) ? list.length : 0; if (n > max) fail(`${name} は ${max} 個まで（${n} 個ある）`); },
      need: spec => boxNeed(spec, M),
      fitPacket(parts, ids, tok, opt) { fitPacket(parts, ids, tok, opt, this.fail); }, // this.fail: trace ではステップの場所つきの fail
      text: v => (typeof v === 'string' ? { label: v } : isObj(v) && typeof v.label === 'string' ? { label: v.label, sub: v.sub } : null),
      local: name => (typeof name === 'string' && name.startsWith(prefix) ? name.slice(prefix.length) : name),
    };
  }
  // 箱に要る大きさ（字と枠の余白・✓ の分を含む。build の「箱が小さいかもしれない」と同じ見積もり）。check: false で ✓ の分を取らない
  function boxNeed(spec, M) {
    const n = { kind: 'box', w: 0, h: 200, ...spec };
    const need = ND.contentNeed(n, [{ text: spec.label, size: spec.size }], spec.check !== false, M, LIB.textUnits);
    return { w: Math.ceil(need.w), h: Math.ceil(need.h) };
  }
  // 型の layout が返したものの形（型を作る人の間違いを早く知らせる）
  function checkParts(parts, tag) {
    const bad = [], seen = new Set();
    const say = m => bad.push(`${tag}型の layout が返したもの: ${m}`);
    if (!isObj(parts) || !Array.isArray(parts.nodes) || (parts.edges != null && !Array.isArray(parts.edges))) throw new Stop([`${tag}型の layout は { nodes: [...], edges: [...] } を返す`]);
    const edges = parts.edges || [];
    const names = parts.nodes.flatMap(n => [n.id].concat(LIB.subLines(n).map(l => l.id))).concat(edges.map(e => e.id));
    names.forEach(id => { if (typeof id !== 'string' || !NAME.test(id)) say(`名前「${id}」は空白・+ を含まない文字`); else if (seen.has(id)) say(`名前「${id}」が重なる`); seen.add(id); });
    const nodeIds = new Set(parts.nodes.map(n => n.id));
    edges.forEach(e => { if (!nodeIds.has(e.from) || !nodeIds.has(e.to)) say(`線 ${e.id} の from・to（${e.from}・${e.to}）が型の箱に無い`); });
    if (bad.length) throw new Stop(bad);
    return { nodes: parts.nodes, edges };
  }
  // 名前を <図の id>.<名前> にする（行と aside も）。型の箱と線は、既定で普通の見た目（plain。✓ の無い実線の積み木）
  const renameSubs = (n, R) => ({ ...(n.lines ? { lines: n.lines.map(l => ({ ...l, id: R(l.id) })) } : {}), ...(n.aside && typeof n.aside.id === 'string' ? { aside: { ...n.aside, id: R(n.aside.id) } } : {}) });
  function prefixParts(parts, id) {
    const P = name => `${id}.${name}`;
    return {
      nodes: parts.nodes.map(n => ({ ...n, id: P(n.id), state: n.state || 'plain', ...renameSubs(n, P) })),
      edges: parts.edges.map(e => ({ ...e, id: P(e.id), from: P(e.from), to: P(e.to), state: e.state || 'plain' })),
    };
  }
  const namesOf = parts => parts.nodes.flatMap(n => [n.id].concat(LIB.subLines(n).map(l => l.id))).concat(parts.edges.map(e => e.id));
  const listNames = parts => { const a = namesOf(parts); return a.slice(0, SHOW_NAMES).join('・') + (a.length > SHOW_NAMES ? ' …' : ''); };
  // omit: 箱・線を消す。消した箱につながる線も消える
  function applyOmit(parts, omit, say) {
    const gone = new Set();
    if (omit == null) return { ...parts, gone };
    if (!Array.isArray(omit)) { say('omit は名前の配列（[\'t.1\', ...]）'); return { ...parts, gone }; }
    const ids = new Set(parts.nodes.map(n => n.id).concat(parts.edges.map(e => e.id)));
    omit.forEach(name => { if (ids.has(name)) gone.add(name); else say(`omit の「${name}」は図に無い（箱と線: ${listNames(parts)}）`); });
    const nodes = parts.nodes.filter(n => !gone.has(n.id));
    const edges = parts.edges.filter(e => !gone.has(e.id) && !gone.has(e.from) && !gone.has(e.to));
    parts.edges.forEach(e => { if (!edges.includes(e)) gone.add(e.id); });
    parts.nodes.filter(n => gone.has(n.id)).forEach(n => LIB.subLines(n).forEach(l => gone.add(l.id))); // 行と aside は箱と一緒に消える
    return { nodes, edges, gone };
  }
  // edit: { 名前: { 直す項目 } }。箱は dx・dy で場所をずらせる（ほかの項目は上書き）。行も名前で直せる。
  // 箱を動かしても線の via（折れ点の絶対座標）は動かない（線も edit で via を直す。README）。
  // 線のつなぎ先（from・to）は型が決めるので変えない（自分の箱へは自分の edges でつなぐ。型の中の名前を指せる）
  function applyEdit(parts, edit, say) {
    if (edit == null) return parts;
    if (!isObj(edit)) { say('edit は { 名前: { 直す項目 } } と書く'); return parts; }
    const all = new Set(namesOf(parts));
    Object.entries(edit).forEach(([name, p]) => {
      if (!all.has(name)) say(`edit の「${name}」は図に無い（${listNames(parts)}）`);
      else if (!isObj(p)) say(`edit の「${name}」は { 直す項目 } と書く`);
      else editProblem(parts, name, p).forEach(m => say(`edit の「${name}」: ${m}`));
    });
    const patch = x => (isObj(edit[x.id]) ? { ...x, ...edit[x.id] } : x);
    const node = n => {
      const p = isObj(edit[n.id]) ? edit[n.id] : null;
      const moved = p ? (({ dx, dy, ...rest }) => ({ ...n, ...rest, x: n.x + (dx || 0), y: n.y + (dy || 0) }))(p) : n;
      const withLines = n.lines ? { ...moved, lines: moved.lines.map(patch) } : moved;
      // aside も行と同じに名前で直す（id は変えられない。editProblem が止める）
      return n.aside && isObj(edit[n.aside.id]) ? { ...withLines, aside: { ...moved.aside, ...edit[n.aside.id] } } : withLines;
    };
    return { ...parts, nodes: parts.nodes.map(node), edges: parts.edges.map(patch) };
  }
  // 1 つの名前の直し方の間違い（文の配列）
  function editProblem(parts, name, p) {
    const isEdge = parts.edges.some(e => e.id === name), isLine = !isEdge && !parts.nodes.some(n => n.id === name);
    const num = v => typeof v === 'number' && Number.isFinite(v);
    const out = [];
    if ('id' in p) out.push('id は変えられない');
    // x・y は場所のずらし（dx・dy）のあとに元の場所で上書きされ、黙って効かなかった（2026-12-10 のレビュー）
    if ('x' in p || 'y' in p) out.push('x・y は直せない（箱の場所は dx・dy〈px〉でずらす）');
    if ('lines' in p) out.push(`lines は直せない（行は行の名前で直す: ${name}.<行>）`);
    if ((isEdge || isLine) && ('dx' in p || 'dy' in p)) out.push('dx・dy は箱だけに使う');
    else {
      const badK = ['dx', 'dy'].find(k => p[k] !== undefined && !num(p[k]));
      if (badK) out.push(`dx・dy は数（px。${badK} が「${JSON.stringify(p[badK])}」）`);
    }
    if (isEdge && ('from' in p || 'to' in p)) out.push('from・to は変えられない（型の線のつなぎ先は型が決める。ほかの箱へは自分の edges でつなぐ）');
    if (isEdge && 'via' in p && !(Array.isArray(p.via) && p.via.every(q => Array.isArray(q) && q.length === 2 && q.every(num)))) {
      out.push(`via は折れ点の [[x, y], …]（「${JSON.stringify(p.via)}」）`);
    }
    // 小数の labelSeg は線の札の見張り（lib.js の labelPoint）で区間を引けず TypeError になった。範囲は build が線の形から見る
    if (isEdge && p.labelSeg != null && !Number.isInteger(p.labelSeg)) {
      out.push(`labelSeg は区間の番号（整数。0 から数え、−1 は最後の区間。「${typeof p.labelSeg === 'number' ? p.labelSeg : JSON.stringify(p.labelSeg)}」）`);
    }
    return out;
  }

  // ---------------------------------------------------------------- 決まった動き（reveal・trace）
  function expandStep(s, i, figs, file, errors, grown, shown) {
    if (!s || !Array.isArray(s.motion) || !s.motion.some(isMacro)) return s;
    const acc = { motion: [], set: {}, delay: {}, revealed: new Set() }; // revealed: reveal が置いた動き（lead を付ける候補）
    s.motion.forEach((m, j) => {
      if (!isMacro(m)) { acc.motion.push(m); return; }
      const where = `${file}: ステップ ${i + 1}: motion[${j}]（${m.do}）: `;
      const f = figs.byId[m.on];
      if (!f) { errors.push(`${where}on「${m.on}」という図が無い（図: ${Object.keys(figs.byId).join('・') || 'なし'}）`); return; }
      try { runMacro(f, m, where, acc, grown, shown[f.id] || (shown[f.id] = new Set())); } catch (e) { if (!(e instanceof Stop)) throw e; errors.push(...e.list); }
    });
    const out = { ...s, motion: acc.motion };
    if (Object.keys(acc.set).length || s.set) out.set = { ...acc.set, ...(s.set || {}) };       // 自分で書いた set が勝つ
    if (Object.keys(acc.delay).length || s.delay) out.delay = { ...acc.delay, ...(s.delay || {}) };
    return leadPops(out, acc.revealed);
  }
  // 型の reveal の pop に、同じステップのより遅い delay（trace の set・自分で書いた delay）があると、状態が delay で切り替わるので
  // pop が効かず delay の時刻まで出なかった（build も check も黙って通っていた）。その pop に lead を付け、engine に pop の時刻から出させる
  function leadPops(out, revealed) {
    const delay = out.delay || {};
    const late = m => m.do === 'pop' && !m.out && revealed.has(m) && typeof delay[m.on] === 'number' && delay[m.on] > (m.at || 0);
    if (!out.motion.some(late)) return out;
    return { ...out, motion: out.motion.map(m => (late(m) ? { ...m, lead: true } : m)) };
  }
  function runMacro(f, m, where, acc, grown, shown) {
    const bad = [];
    const tag = `${where}図 ${f.id}（${f.fig.type}）: `;
    const say = x => bad.push(tag + x);
    const fn = f.def[m.do];
    if (typeof fn !== 'function') say(`型 ${f.fig.type} には ${m.do} が無い`);
    unknownKeys(m, MACRO_KEYS.concat(m.do === 'reveal' ? ['only'].concat(f.def.revealKeys || []) : f.def.traceKeys || []), say);
    const at = m.at == null ? 0 : m.at;
    if (!(typeof at === 'number' && Number.isFinite(at) && at >= 0)) say('at は 0 以上の秒（数）');
    const only = m.do === 'reveal' && m.only != null ? readOnly(f, m.only, say) : null;
    if (bad.length) throw new Stop(bad);
    const fail = x => { throw new Stop([tag + x]); };
    // 札の見張り（ctx.fitPacket）と ctx.final は、edit・omit のあとの形で見る（edit の dx で箱を離せば通り、寄せれば止まる。omit した線は見ない）。
    // 札の見張りは大きくした形と大きくした札で、型に渡す ctx.final は基準の大きさに戻した形（型の定数の見積もりと合う）
    const fin = finalParts(f), alive = new Set(fin.edges.map(e => e.id));
    const mctx = { ...f.ctx, fail, final: FS.unapply(fin, f.k, f.area), fitPacket: (parts, ids, tok, opt) => fitPacket(fin, ids.filter(id => alive.has(id)), tok, opt, fail, packetSize(f)) };
    const beats = callType(() => fn(f.fig, f.local, m, mctx), tag, m.do);
    if (!Array.isArray(beats)) throw new Stop([`${tag}型の ${m.do} は拍の配列（[{ items: [...], gap }]）を返す`]);
    if (m.do === 'trace') traceCut(f, beats, fail);
    schedule(f, beats, at, only, acc, m.do === 'reveal' ? grown : null, tag, m.do === 'reveal' ? shown : null);
  }
  // trace の道が omit で消した線・箱をまたいで、その先の箱まで光らせていないか（型は omit の前の部品で道を決めるので、仕組みが見張る）。
  // 道に出てくる箱（動きの対象の箱と、通る線の両端）が、消した所を除くと離れてしまうなら止める。道の終わりの箱を消しただけなら、手前までたどる
  function traceCut(f, beats, fail) {
    const P = name => `${f.id}.${name}`, gone = name => f.gone.has(P(name));
    const on = beats.flatMap(b => ((b && b.items) || []).filter(Boolean).map(it => it.on));
    const isNode = new Set(f.local.nodes.map(n => n.id)), walked = f.local.edges.filter(e => on.includes(e.id));
    const boxes = new Set(on.filter(n => isNode.has(n)).concat(walked.flatMap(e => [e.from, e.to])));
    const all = groups([...boxes], walked), alive = groups([...boxes].filter(n => !gone(n)), walked.filter(e => !gone(e.id)));
    const lit = Array.from(new Set(on.filter(n => isNode.has(n) && !gone(n)))); // 動きの順（先に出てくるほうが道の手前）
    const cut = lit.find((n, i) => lit.slice(0, i).some(m => all(m) === all(n) && alive(m) !== alive(n)));
    if (cut === undefined) return;
    const lost = Array.from(new Set(on.filter(gone))).map(P);
    fail(`trace の道の ${lost.join('・')} は omit で消してある（その先の ${P(cut)} まで札なしで光ってしまう）。omit から外すか、消した所を通らないように trace の行き先（to・from など）を選ぶ`);
  }
  // 箱のまとまり（線でつながる箱どうしが同じ代表になる）。名前 → 代表の名前
  function groups(ids, edges) {
    const up = Object.create(null);
    ids.forEach(id => { up[id] = id; });
    const root = id => (up[id] === id ? id : (up[id] = root(up[id])));
    edges.forEach(e => { if (e.from in up && e.to in up) up[root(e.from)] = root(e.to); });
    return root;
  }
  // 図の今の形（edit・omit のあと）を、型の中の名前（接頭辞なし）で
  function finalParts(f) {
    const L = name => name.slice(f.id.length + 1);
    return {
      nodes: f.nodes.map(n => ({ ...n, id: L(n.id), ...renameSubs(n, L) })),
      edges: f.edges.map(e => ({ ...e, id: L(e.id), from: L(e.from), to: L(e.to) })),
    };
  }
  // only: 書いた名前（<図>.<名前> か <名前>）の箱と、その箱へ入る線だけを出す
  function readOnly(f, only, say) {
    if (!Array.isArray(only)) { say('only は名前の配列'); return null; }
    const names = new Set(namesOf(f.local));
    const out = new Set();
    only.forEach(x => { const n = f.ctx.local(x); if (names.has(n)) out.add(n); else say(`only の「${x}」は図 ${f.id} に無い`); });
    return out;
  }
  // 拍（beat）を順に並べる: 拍の中の項目は「拍の頭＋at」に起こし、次の拍は gap 秒あと。出す項目の無い拍は詰める。
  // only: 書いた名前と、書いた箱へ入る線。ただし線のもう一方の箱が、この reveal が出す箱で、前のステップでも今も出さないなら、
  // その線は出さない（出ていない箱から線が伸びない。線の名前を書けば出す）。shown は前のステップまでに reveal で出した箱と伸ばした線
  // （出した分を足す。自分で消したものは forgetGone が外す）。
  // reveal は、もう出ている箱の pop と、もう伸びた線の grow を落とす（出し直すと不透明度が 1 から 0.09 に落ちてちらつく。一部を出したあとに全部を出すとき）
  function schedule(f, beats, at, only, acc, grown, tag, shown) {
    const edgeOf = Object.create(null);
    f.local.edges.forEach(e => { edgeOf[e.id] = e; });
    const names = new Set(namesOf(f.local));
    const popped = new Set(beats.flatMap(b => ((b && b.items) || []).filter(x => x && x.do === 'pop').map(x => x.on)));
    const before = new Set(shown || []); // 前のステップまで（と、このステップの前の reveal）で出した箱と伸ばした線
    const again = it => shown && (it.do === 'pop' || (it.do === 'grow' && edgeOf[it.on])) && before.has(it.on);
    const fromOk = e => only.has(e.from) || (shown && shown.has(e.from)) || !popped.has(e.from);
    const keep = it => !f.gone.has(`${f.id}.${it.on}`) && !again(it) && (!only || only.has(it.on) || (edgeOf[it.on] && only.has(edgeOf[it.on].to) && fromOk(edgeOf[it.on])));
    let t = 0;
    beats.forEach(beat => {
      const items = ((beat && beat.items) || []).filter(Boolean);
      items.forEach(it => { if (!names.has(it.on)) throw new Stop([`${tag}型の動きが、無い名前「${it.on}」を指した`]); });
      const kept = items.filter(keep);
      if (shown) kept.forEach(it => { if (it.do === 'pop' || (it.do === 'grow' && edgeOf[it.on])) shown.add(it.on); });
      if (!kept.length) return;
      kept.forEach(it => place(f, it, round3(at + t + (it.at || 0)), acc, grown, edgeOf));
      t += typeof beat.gap === 'number' ? beat.gap : BEAT_GAP;
    });
  }
  // ステップの set の hide と pop の out で消した型の箱・線を、出したもの（shown）から外す（次の reveal が出し直す。2026-12-10 のレビュー:
  // reveal で出した箱を自分の set で消したあと、もう一度 reveal しても「出ている」と見て何も出さなかった）。ステップはそのまま返す
  function forgetGone(s, shown) {
    if (!isObj(s)) return s;
    const hides = v => String(v == null ? '' : v).split('+').map(x => x.trim()).includes('hide');
    const gone = Object.entries(isObj(s.set) ? s.set : {}).filter(([, v]) => hides(v)).map(([id]) => id)
      .concat((Array.isArray(s.motion) ? s.motion : []).filter(m => isObj(m) && m.do === 'pop' && m.out && typeof m.on === 'string').map(m => m.on));
    gone.forEach(id => {
      const dot = id.indexOf('.'), set = dot > 0 ? shown[id.slice(0, dot)] : null;
      if (set) set.delete(id.slice(dot + 1));
    });
    return s;
  }
  // 1 つの項目を置く。{ do: 'set', on, to } は状態の切り替え（set と delay）。reveal の線の grow は、その線の状態のまま伸ばし、
  // 線を最初は出さない（grown。set に入れる）。trace の grow（grown が null）は線を隠さず、同じ拍の set の状態（active）で光って伸びる
  function place(f, it, when, acc, grown, edgeOf) {
    const id = `${f.id}.${it.on}`;
    if (it.do === 'set') { acc.set[id] = it.to; acc.delay[id] = when; return; }
    // 大きくした図の trace の札は、字も同じ倍率（型が size を書いた札はそのまま）。trace の札には印 labelFade を付け、線の丸札の手前で
    // 消えるのをその札だけにする（型の並べ方は札のある線にも札を流す。自分で書いた packet は消えず、札に重なれば check が知らせる）
    const pkt = it.do === 'packet' ? { ...(it.size == null && packetSize(f) ? { size: packetSize(f) } : {}), ...(grown ? {} : { labelFade: true }) } : {};
    const item = { ...it, on: id, at: when, ...pkt };
    acc.motion.push(item);
    if (grown) acc.revealed.add(item);
    if (grown && it.do === 'grow' && edgeOf[it.on]) {
      grown.add(id);
      if (!(id in acc.set)) acc.set[id] = (f.edges.find(e => e.id === id) || {}).state || 'plain';
    }
  }

  global.EP.figures = { register, types, expand, FigureError, DEFAULT_AREA, BEAT_GAP, MACROS };
})(typeof window !== 'undefined' ? window : globalThis);
