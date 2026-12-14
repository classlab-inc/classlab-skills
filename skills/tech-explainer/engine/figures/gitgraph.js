/* 図の型 gitgraph（Git のツリー）。元の tech（slidegen の Git のツリー）の表し方に合わせる:
 * ブランチ＝横の段（上から branches の順）で、段ごとに色の違う太い管（既定は上から muted〈main。濃いめの灰〉・accent〈枝〉・warn・ink。
 * テーマの gray〈薄い灰〉は水色と明るさが同じで、白黒や色覚の型で main と枝が見分けにくいので、main の既定にしない。書けば使える）。
 * コミット＝段の色で塗った丸い点（左から時間の順に 1 列ずつ）。合わさった点は行き先の段の色の白抜きの太い輪（gitgraph の図に BPMN の終わりは無いので紛れない）。
 * 分かれる線は元の点の右から出て、半列右で斜めに下り、次の列で子の段に着く。合わさる線は合わさる点の半列手前で斜めに上がる（下りる）。
 * 分かれる線の横の部分（元の点から分かれ目まで）は元の段の色（headTone。元の段の線がまだ伸びていないあいだも、枝の色が元の段を走って見えない）。
 * 直角に折らない（直角だと main と枝が長方形の枠に見え、Git のツリーに見えない）。
 * 点の名前は点の下（段ごとに同じ高さ）、段の名前は左の等幅の太字 40px（名前から点へは線を引かない。最初の列は名前の列のすぐ右で、幅が余れば名前と点を
 * ひとまとめに真ん中へ）。タグは点の真上の旗の形の札（どの段の色とも違う ink。段に ink があれば accentTint）と柄、補足（note）は図の上の帯の札から点線で点へ。
 * 段をまたぐ線は同じ段の線より先に書く（線は書いた順に重なる。分かれる線の横の部分は元の段の線の下に隠れる）。
 * データ: branches: ['main', { name: 'fix/login', tone: 'accent' }]（1〜4 本。文字か { name, tone }。tone は muted・gray・accent・ink・warn。
 *           tone を書かない段は、上からの順の既定の色のうち、書いた段の色と重ならないもの〈main を ink にしても 3 本目は ink にならない〉。先頭が根の段。
 *           名前は空白・+ を含まない。分かれる段は、分ける元の段より後ろに書く。型の作る名前〈数字と - だけ・n.msg・n.note・n.note-n〉と同じ名前は使えない）
 *         events: [{ type: 'commit', branch: 'main', label: 'いま' }, …]（1〜12 個。時間の順）
 *           commit: branch に点を足す（label・sub は点の下の字、note は上の帯の補足の札。どれも省ける）
 *           branch: branch を from（省くと先頭の段）の今の先頭の点から分ける（点は足さない。その段の最初の点で分かれる線が出る）
 *           merge:  from の今の先頭を branch に合わせる点を足す（label・sub・note は省ける）。下の段から上の段へも、上の段から下の段へ
 *                   （main を枝へ取り込む）も書ける。from の先頭が、もう branch の先頭の祖先なら止める〈Git の Already up to date〉
 *           tag:    branch の今の先頭の点の真上に旗 label を付ける（1 つの点に 1 つまで。旗は ✓ の分を取らないので done にしない）
 * 名前: 箱 <段の名前>（段の頭の字。例 main）・n（n 番目の出来事の点〈commit・merge〉か旗〈tag〉。branch の出来事は箱を作らない）・
 *       n.msg（点の下の字）・n.note（補足の札）
 *       線 a-b（点 a から点 b へ。同じ段の線・分かれる線・合わさる線）・n-t（点 n から旗 t への柄）・n.note-n（補足の点線。旗のある点では旗に着く。
 *       omit で旗を消すと、その点線も消える）
 * 決まった動き: reveal＝根の段の名前 → 出来事の順に、入る線が左から伸びて点 → 名前（branch は段の名前・merge は合わさる線と行き先の段の線が
 *                       同時に伸びて輪の点・波紋・名前・tag は柄が上へ伸びて旗）。補足は点（旗のある点は旗）のあとに札 → 点線が下へ伸びる → 点に波紋
 *               trace＝時間の順に点を光らせる（光った点から入る線を札が進み、線は札と一緒に光る〈active。色は段の色のまま、縁が太く外に段の色の淡い光〉。
 *                     点も塗りのまま光る。合わさった点は 2 本の線が着いてから波紋。旗・補足・柄はたどらない）。札の字が線に収まらないときはエラー。
 *                     to: '<図>.n' でその点と、その点の祖先（入る線をさかのぼって着ける点。Git の履歴）だけ・branch: '<段の名前>' でその段の点だけ・
 *                     text・icon で札の字・アイコン（既定はアイコン arrow）
 */
(function (global) {
  'use strict';
  // 字の大きさ px（段の名前・点の名前・点の名前の sub・旗・補足）。段の名前は元の絵でいちばん目立つ字なので、点の名前より大きく
  const SIZE = { lane: 40, msg: 26, sub: 24, tag: 24, note: 24 };
  const DOT = 48;                 // 点の直径 px
  const MERGE_DOT = 58;           // 合わさった点の直径 px（白抜きの輪が普通の点より目立つ 1.2 倍）
  const MAX_BRANCHES = 4;
  const MAX_EVENTS = 12;
  const TONES = ['muted', 'gray', 'accent', 'ink', 'warn']; // 段の色に書けるもの
  // 段の既定の色（上からこの順。main は濃いめの灰・枝は水色・3 本目は橙。いちばん強い濃紺は最後〈元の tech の 3 本目も main より目立たない〉）
  const DEFAULT_TONES = ['muted', 'accent', 'warn', 'ink'];
  const LATIN = 1.3;              // 半角の字（英字・記号）は units の見積もり（0.5 字）より広く出るので、この倍で幅を取る
  const CLEAR = 30;               // 線と字・旗・点のあいだ px（線の上を進む札 packet の高さ 44px の半分＋8px）
  const LABEL_GAP = 24;           // 段の名前の列と、最初の列のもの（点・名前・旗・補足）の左の端のあいだ px（元の絵では名前と最初の点がほとんど接する）
  const PITCH_MAX = 280;          // 列の間隔の上限 px（元の 04.png の列の間隔 約 276px。点が少ないときに広がり過ぎない。字が離す決まりでこれより広い列を要るときは、その幅）
  // 旗の塗り（前から順に、どの段の色とも違うもの）。段と同じ色だと、その段の印に読める（main の旗が水色の枝の印に見える）。ink の旗の字は白
  const FLAG_FILLS = ['ink', 'accentTint'];
  const SLOPE = 1.5;              // 斜めの線の傾き（段のあいだ ÷ 列の半分）の目安。元の絵の見た目の比
  const ROW_EXTRA = 80;           // 傾きを目安に近づけるために段の間隔を広げる上限 px（置き場所が余るとき）
  const FLAG_SHIFT = 8;           // 上から下りる斜めの線が入る点の旗を、左の端が点の真ん中のこれだけ右に来るよう寄せる px（線が旗を横切らない）
  const FLAG_STEM_IN = 8;         // 寄せた旗の柄を、旗の左の端からこれだけ内に立てる px（旗の左の角の丸みの分。柄が角の外に出ない）
  const FLAG_PAD = { l: 24, r: 20 }; // 旗の字の左の余白（engine.css の .body の左右 24px）と右の余白（check の字と枠 16px＋4）
  const NUDGE_MAX = 60;           // 急な斜めの線（段を 2 つ以上またぐ・列が狭い）から名前・旗を離すために、さらに右へ寄せる上限 px
  const FIT_ROUNDS = 40;          // 寄せ・列の間隔・段の高さを合わせる回数の上限（寄せは増やすだけ、列の間隔は広げるだけなので止まる）
  const PITCH_STEP = 8;           // 斜めの線がまわりの点・字・旗に近いとき、列の間隔を 1 回に広げる px
  const DUR = { grow: 0.45, cross: 0.6, packet: 0.8, stem: 0.25, note: 0.4 }; // 伸びる秒（同じ段・段をまたぐ・柄・補足の点線）と、札が進む秒
  const TYPES = ['commit', 'branch', 'merge', 'tag'];
  const EVENT_KEYS = {
    commit: ['type', 'branch', 'label', 'sub', 'note'], branch: ['type', 'branch', 'from'],
    merge: ['type', 'branch', 'from', 'label', 'sub', 'note'], tag: ['type', 'branch', 'label'],
  };
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  // 型の作る名前（点・旗 n・線 a-b・点の名前 n.msg・補足 n.note・補足の点線 n.note-n）。段の名前に使えない
  const MADE = /^(?:[\d-]+|\d+\.(?:msg|note)|\d+\.note-\d+)$/;

  // ---------------------------------------------------------------- データの検証（出来事を順にたどって点と線を決める）
  function readBranches(fig, ctx) {
    if (!Array.isArray(fig.branches) || !fig.branches.length) ctx.fail(`branches（段の名前の配列。1〜${MAX_BRANCHES} 個）が要る`);
    ctx.limit('branches', fig.branches, MAX_BRANCHES);
    const read = fig.branches.map((b, i) => readBranch(b, i, ctx));
    const list = defaultTones(read);
    list.forEach((b, i) => { if (list.findIndex(x => x.name === b.name) !== i) ctx.fail(`branches の「${b.name}」が重なる（段の名前は 1 つずつ）`); });
    return list;
  }
  // tone を書かない段の色: 自分の順の既定の色から、書いた段・先に決めた段の色と重ならないものを順に探す
  // （main だけ ink にしたとき、3 本目が既定の ink になって main と同じ色にならない）
  function defaultTones(list) {
    const used = new Set(list.map(b => b.tone).filter(Boolean));
    return list.map((b, i) => {
      if (b.tone) return b;
      const tone = DEFAULT_TONES.map((_, k) => DEFAULT_TONES[(i + k) % DEFAULT_TONES.length]).find(t => !used.has(t)) || DEFAULT_TONES[i];
      used.add(tone);
      return { ...b, tone };
    });
  }
  // 段 1 つ: 文字か { name, tone }。tone を省くと null（defaultTones が既定の色を決める）
  function readBranch(b, i, ctx) {
    if (isObj(b)) Object.keys(b).forEach(k => { if (!['name', 'tone'].includes(k)) ctx.fail(`branches[${i}] の知らない項目「${k}」（name・tone）`); });
    const name = isObj(b) ? b.name : b, tone = isObj(b) && b.tone != null ? b.tone : null;
    if (typeof name !== 'string' || !/^[^\s+]+$/.test(name)) ctx.fail(`branches の「${name}」は空白・+ を含まない文字（{ name, tone } なら name に書く）`);
    if (tone !== null && !TONES.includes(tone)) ctx.fail(`branches[${i}] の tone「${tone}」は ${TONES.join('・')} のどれか`);
    if (MADE.test(name)) {
      ctx.fail(`branches の「${name}」は、型の作る名前（点 n・線 a-b・点の名前 n.msg・補足 n.note・補足の点線 n.note-n）と同じになるので使えない（数字と - だけ・n.msg・n.note の形を避ける）`);
    }
    return { name, tone };
  }
  function readEvents(fig, ctx, list) {
    if (!Array.isArray(fig.events) || !fig.events.length) ctx.fail(`events（出来事の配列。1〜${MAX_EVENTS} 個）が要る`);
    ctx.limit('events', fig.events, MAX_EVENTS);
    const branches = list.map(b => b.name);
    // head・base・tone・row は段の名前で引く辞書。元（prototype）を持たない（段の名前が constructor・toString でも、元の値と取り違えない）
    const dict = f => Object.assign(Object.create(null), Object.fromEntries(list.map((b, i) => [b.name, f(b, i)])));
    const st = { branches, tone: dict(b => b.tone), row: dict((b, i) => i), head: Object.create(null), base: Object.create(null),
      open: new Set([branches[0]]), dots: [], tags: [], events: [] };
    fig.events.forEach((ev, i) => readEvent(ev, i, st, ctx));
    if (!st.dots.length) ctx.fail('events に点（commit か merge）が 1 つも無い');
    return st;
  }
  function readEvent(ev, i, st, ctx) {
    const where = `events[${i}]`;
    if (!isObj(ev)) ctx.fail(`${where} は { type, branch, ... } と書く`);
    if (!TYPES.includes(ev.type)) ctx.fail(`${where} の type「${ev.type}」は ${TYPES.join('・')} のどれか`);
    Object.keys(ev).forEach(k => { if (!EVENT_KEYS[ev.type].includes(k)) ctx.fail(`${where}（${ev.type}）の知らない項目「${k}」（${EVENT_KEYS[ev.type].join('・')}）`); });
    if (!st.branches.includes(ev.branch)) ctx.fail(`${where} の branch「${ev.branch}」は branches（${st.branches.join('・')}）のどれか`);
    const id = String(i + 1);
    if (ev.type === 'branch') return openBranch(ev, where, id, st, ctx);
    if (ev.type === 'tag') return addTag(ev, where, id, st, ctx);
    if (ev.label != null && typeof ev.label !== 'string') ctx.fail(`${where} の label は文字`);
    if (ev.sub != null && (typeof ev.sub !== 'string' || !ev.label)) ctx.fail(`${where} の sub は label と一緒に文字で書く`);
    if (ev.note != null && (typeof ev.note !== 'string' || !ev.note)) ctx.fail(`${where} の note（補足の札）は空でない文字`);
    if (!st.open.has(ev.branch)) ctx.fail(`${where}: ${ev.branch} はまだ分かれていない（先に { type: 'branch', branch: '${ev.branch}', from: … } を書く）`);
    return addDot(ev, where, id, st, ctx);
  }
  function openBranch(ev, where, id, st, ctx) {
    const from = ev.from == null ? st.branches[0] : ev.from;
    if (st.open.has(ev.branch)) ctx.fail(`${where}: ${ev.branch} はもう始まっている（branch は 1 つの段に 1 回）`);
    if (!st.branches.includes(from) || from === ev.branch) ctx.fail(`${where} の from「${from}」は ${ev.branch} のほかの段の名前`);
    if (!st.head[from]) ctx.fail(`${where}: from の ${from} にまだ点が無い（分ける元の点が要る）`);
    if (st.row[ev.branch] < st.row[from]) {
      ctx.fail(`${where}: ${ev.branch} の段を、分ける元の ${from} より下に置く（branches で ${from} より後ろに書く。分かれる線は元の点から下へ出る）`);
    }
    st.base[ev.branch] = st.head[from];
    st.open.add(ev.branch);
    st.events.push({ type: 'branch', id, branch: ev.branch });
  }
  function addTag(ev, where, id, st, ctx) {
    if (typeof ev.label !== 'string' || !ev.label) ctx.fail(`${where}: tag には label（札の字）が要る`);
    const dot = st.head[ev.branch];
    if (!dot) ctx.fail(`${where}: ${ev.branch} にまだ点が無い（札を付ける点が要る）`);
    if (st.tags.some(t => t.dot === dot)) ctx.fail(`${where}: 点 ${dot} には札がもう付いている（札は 1 つの点に 1 つまで）`);
    const tag = { type: 'tag', id, dot, label: ev.label };
    st.tags.push(tag);
    st.events.push(tag);
  }
  // 点を足す。入る線（ins）: 同じ段の前の点から（lane）か、分かれた元の点から（fork）か。merge は合わさる線（merge）も。根の段の最初の点には入る線が無い
  function addDot(ev, where, id, st, ctx) {
    const b = ev.branch, ins = [];
    const src = ev.type === 'merge' ? mergeSource(ev, where, st, ctx) : null;
    if (src) ins.push({ from: src, kind: 'merge' });
    if (st.head[b]) ins.push({ from: st.head[b], kind: 'lane' });
    else if (st.base[b]) ins.push({ from: st.base[b], kind: 'fork' });
    const dot = { type: ev.type, id, branch: b, col: st.dots.length, label: ev.label || null, sub: ev.sub, note: ev.note || null,
      ins: ins.map(x => ({ ...x, edge: `${x.from}-${id}` })) };
    st.dots.push(dot);
    st.events.push(dot);
    st.head[b] = id;
  }
  // merge の合わせる元の点（from の今の先頭）。上の段から下の段への取り込み（main を枝へ）も書ける
  function mergeSource(ev, where, st, ctx) {
    const b = ev.branch;
    if (!st.branches.includes(ev.from) || ev.from === b) ctx.fail(`${where} の from「${ev.from}」は ${b} のほかの段の名前`);
    const src = st.head[ev.from];
    if (!src) ctx.fail(`${where}: from の ${ev.from} にまだ点が無い（合わせる点が要る）`);
    if (!st.head[b] && st.base[b] === src) ctx.fail(`${where}: 合わせる新しい点が無い（from の ${ev.from} の先頭が、${b} の分かれたところのまま）`);
    // Git の記法: from の先頭が branch の先頭（か分かれた所）の祖先か同じ点なら、合わせるものが無い（Already up to date。マージの点はできない）
    const tip = st.head[b] || st.base[b];
    if (tip && (tip === src || ancestorsOf(st.dots, tip).has(src))) {
      ctx.fail(`${where}: from の ${ev.from} の先頭（点 ${src}）は、もう ${b} に合わさっている（Git では Already up to date で、マージの点はできない。先に ${ev.from} に commit を足す）`);
    }
    return src;
  }
  function read(fig, ctx) {
    const m = readEvents(fig, ctx, readBranches(fig, ctx));
    m.dotOf = Object.fromEntries(m.dots.map(d => [d.id, d]));
    m.tagOf = Object.fromEntries(m.tags.map(t => [t.dot, t]));
    return m;
  }
  // 点 id の祖先（入る線をさかのぼって着ける点。Git の履歴）
  function ancestorsOf(dots, id) {
    const by = new Map(dots.map(d => [d.id, d])), out = new Set(), stack = [id];
    while (stack.length) {
      const d = by.get(stack.pop());
      (d ? d.ins : []).forEach(x => { if (!out.has(x.from)) { out.add(x.from); stack.push(x.from); } });
    }
    return out;
  }
  const radius = d => (d.type === 'merge' ? MERGE_DOT : DOT) / 2;

  // ---------------------------------------------------------------- 大きさ
  // 字の幅 px（半角は LATIN 倍）
  function inkW(ctx, s, size) {
    const lineW = line => Array.from(line).reduce((a, c) => { const u = ctx.units(c); return a + (u < 1 ? u * LATIN : u); }, 0) * size;
    return Math.max(0, ...String(s == null ? '' : s).split('\n').map(lineW));
  }
  function textBox(ctx, label, sub, size) {
    const need = ctx.need({ label, sub, size, check: false });
    const w = Math.ceil(Math.max(inkW(ctx, label, size), sub ? inkW(ctx, sub, SIZE.sub) : 0)) + ctx.margin.padX * 2;
    return { w: Math.max(need.w, w), h: need.h };
  }
  // 旗: 字は左寄せで、とがり（高さ×0.35）の手前の四角に収める（check は字の余白を四角の部分で測る）
  function flagBox(ctx, label) {
    const h = ctx.need({ label, size: SIZE.tag, shape: 'flag', check: false }).h;
    return { w: Math.ceil(FLAG_PAD.l + inkW(ctx, label, SIZE.tag) + FLAG_PAD.r + global.EP.lib.flagTip(h)), h };
  }
  function measure(m, ctx) {
    const lanes = m.branches.map(b => ctx.need({ label: b, size: SIZE.lane, kind: 'text', font: 'mono', check: false }));
    const of = (list, f) => Object.fromEntries(list.map(x => [x.id, f(x)]));
    const msg = of(m.dots.filter(d => d.label), d => textBox(ctx, d.label, d.sub, SIZE.msg));
    const flag = of(m.tags, t => flagBox(ctx, t.label));
    const note = of(m.dots.filter(d => d.note), d => textBox(ctx, d.note, null, SIZE.note));
    const max = list => Math.max(0, ...list);
    const inRow = r => m.dots.filter(d => m.row[d.branch] === r);
    return { // 段の名前の高さは偶数にする（名前の真ん中を段の線の高さにそろえる）
      laneW: max(lanes.map(x => x.w)), laneH: Math.ceil(max(lanes.map(x => x.h)) / 2) * 2, msg, flag, note,
      noteH: max(Object.values(note).map(x => x.h)),
      rowR: m.branches.map((_, r) => max(inRow(r).map(radius))),
      rowMsgH: m.branches.map((_, r) => max(inRow(r).filter(d => d.label).map(d => msg[d.id].h))),
      rowFlagH: m.branches.map((_, r) => max(inRow(r).filter(d => m.tagOf[d.id]).map(d => flag[m.tagOf[d.id].id].h))),
    };
  }

  // ---------------------------------------------------------------- 並べ方: 斜めの線と、字・旗の寄せ方
  // 列 i と i+1 のあいだ（gap i）の右の半分を通る斜めの線の、上と下の段（分かれる線は元の点の右、合わさる線は合わさる点の左のあいだ）
  function diagonals(m) {
    const gaps = m.dots.map(() => []);
    m.dots.forEach(d => d.ins.forEach(x => {
      if (x.kind === 'lane') return;
      const a = m.row[m.dotOf[x.from].branch], b = m.row[d.branch];
      gaps[x.kind === 'fork' ? m.dotOf[x.from].col : d.col - 1].push({ top: Math.min(a, b), bot: Math.max(a, b) });
    }));
    return gaps;
  }
  // 点ごとの寄せ方: 左のあいだの斜めの線が、点の下（名前の段）を通るなら名前の左の端を点の真ん中に（線の右に出す）、
  // 点の上（旗の段）を通るなら旗を右へ寄せる
  function placements(m) {
    const gaps = diagonals(m), at = {};
    m.dots.forEach(d => {
      const r = m.row[d.branch], left = d.col > 0 ? gaps[d.col - 1] : [];
      at[d.id] = { labelLeft: left.some(g => g.top <= r && r < g.bot), flagShift: left.some(g => g.top < r && r <= g.bot) };
    });
    return { gaps, at };
  }
  // 段の高さの決まり（列の間隔によらない）。段のあいだ＝max（上の段の下に要る高さ, 下の段の上に要る高さ）＋CLEAR。
  // 補足の帯は、根の段の上に要る高さのさらに ctx.gap 上（補足の札の高さ＋ctx.gap を上に取る）。rel は段の線の高さ（根の段を 0）
  function rowMetrics(S, ctx) {
    const n = S.rowR.length;
    const up = r => S.rowR[r] + (S.rowFlagH[r] ? ctx.gap + S.rowFlagH[r] : 0);
    // 下に要る高さ: 名前があれば名前の下の端（名前の上の端は点の下の端＋ctx.gap。ctx.gap は厚みを含む）、無ければ点の厚みの下の端
    const down = r => S.rowR[r] + (S.rowMsgH[r] ? ctx.gap + S.rowMsgH[r] : ctx.depth);
    const base = Array.from({ length: n - 1 }, (_, r) => Math.max(down(r) + CLEAR, up(r + 1) + CLEAR, S.laneH + ctx.margin.gap));
    const rel = base.reduce((acc, b) => acc.concat([acc[acc.length - 1] + b]), [0]);
    const band = S.noteH ? S.noteH + ctx.gap : 0;
    // 上と下の端: 段の名前（真ん中が段の線の高さ）が点・旗・名前より高く出るときは、名前の半分の高さ（補足の帯は点の列の上なので、名前とは横に離れる）
    const top = Math.max(band + up(0), S.laneH / 2), bottom = Math.max(down(n - 1), S.laneH / 2);
    return { up, base, rel, band, top, noteY: -up(0) - ctx.gap - S.noteH, total: top + rel[n - 1] + bottom };
  }
  // 列に置くもの: 点の真ん中からの左右の端 lo・hi（箱は右に厚みを含む）、上下の端 top・bot（段の線の高さ rel から。段のあいだが最も狭いとき）、
  // どこにあるか band（点・点の下の名前・点の上の旗・図の上の補足）
  function itemsOf(m, d, S, ctx, pl, RM, nd) {
    const R = radius(d), r = m.row[d.branch], y = RM.rel[r], at = pl.at[d.id], t = m.tagOf[d.id];
    const kl = nd[`${d.id}.msg`] || 0, kf = t ? nd[t.id] || 0 : 0;
    const out = [{ lo: -R, hi: R + ctx.depth, top: y - R, bot: y + R + ctx.depth, band: 'dot' }];
    if (d.label) { // 名前の上の端は段で決まる（その段のいちばん大きい点の下の端＋ctx.gap。合わさった点の名前だけ低くならない）
      const b = S.msg[d.id], top = y + S.rowR[r] + ctx.gap;
      out.push({ ...(at.labelLeft ? { lo: kl, hi: kl + b.w } : { lo: -b.w / 2, hi: b.w / 2 }), top, bot: top + b.h, band: 'below' });
    }
    if (t) {
      const b = S.flag[t.id], bot = y - R - ctx.gap;
      out.push({ ...(at.flagShift ? { lo: FLAG_SHIFT + kf, hi: FLAG_SHIFT + kf + b.w + ctx.depth } : { lo: -b.w / 2, hi: b.w / 2 + ctx.depth }), top: bot - b.h, bot: bot + ctx.depth, band: 'above' });
    }
    if (d.note) { const w = S.note[d.id].w; out.push({ lo: -w / 2, hi: w / 2 + ctx.depth, top: RM.noteY, bot: RM.noteY + S.noteH + ctx.depth, band: 'note' }); }
    return out.map(x => ({ ...x, lo: Math.floor(x.lo), hi: Math.ceil(x.hi) }));
  }
  // 列の間隔の下限（離す決まり）: 隣の列のもので、上下のすき間が箱と箱のすき間（MARGIN.gap）より狭いもの同士を、横に CLEAR 離す
  // （段のあいだは列の間隔によらず、置き場所が余れば広がるだけなので、最も狭いときで見れば足りる）。
  // 斜めの線とまわりの字・旗のへだたりは、並べたあとに形で測る（geometry の slantsClear。足りなければ floor を上げて並べ直す）
  function minPitch(m, S, ctx, pl, RM, nd, floor) {
    const cols = m.dots.map(d => itemsOf(m, d, S, ctx, pl, RM, nd));
    const near = (x, y) => Math.max(y.top - x.bot, x.top - y.bot) < ctx.margin.gap;
    let p = Math.max(DOT + ctx.depth + CLEAR, floor);
    cols.slice(0, -1).forEach((a, i) => a.forEach(x => cols[i + 1].forEach(y => { if (near(x, y)) p = Math.max(p, x.hi - y.lo + CLEAR); })));
    return { P: Math.ceil(p / 2) * 2, cols };
  }
  // 列: 段の名前の列の LABEL_GAP 右から、点 1 つ = 1 列（間隔 P は偶数）。離す決まりの下限から、置き場所が余れば PITCH_MAX まで広げる。
  // それでも余る幅は、段の名前と点をひとまとめに area の真ん中へ寄せる分 off にする（点だけを真ん中に置くと、名前が図から離れて浮いて見える）
  function columns(m, S, ctx, pl, RM, nd, floor) {
    const A = ctx.area, n = m.dots.length, { P: pMin, cols } = minPitch(m, S, ctx, pl, RM, nd, floor);
    const lo0 = -Math.min(...cols[0].map(x => x.lo)), hiN = Math.max(...cols[n - 1].map(x => x.hi));
    const width = P => lo0 + (n - 1) * P + hiN;
    const room = A.w - S.laneW - LABEL_GAP;
    if (width(pMin) > room) {
      ctx.fail(`置き場所に入らない（幅。点 ${n} 個に約 ${Math.ceil(S.laneW + LABEL_GAP + width(pMin))}px 要る / area の幅 ${A.w}px。段の名前・点の名前を短くするか、点を減らす）`);
    }
    const cap = Math.max(PITCH_MAX, pMin);
    let P = cap;
    while (P > pMin && width(P) > room) P -= 2;
    const off = Math.floor((room - width(P)) / 2), first = A.x + off + S.laneW + LABEL_GAP + lo0;
    return { P, capped: P >= cap, off, cx: col => first + col * P };
  }
  // 段: 置き場所が余れば、斜めの線の傾き（段のあいだ ÷ 列の半分）が SLOPE に近づくまで、1 段あたり ROW_EXTRA まで広げる。全体を area の上下の真ん中に
  function rows(m, ctx, P, RM) {
    const A = ctx.area, n = m.branches.length;
    if (RM.total > A.h) ctx.fail(`置き場所に入らない（高さ。段 ${n} 本に約 ${Math.ceil(RM.total)}px 要る / area の高さ ${A.h}px）`);
    const want = RM.base.map(b => Math.min(ROW_EXTRA, Math.max(0, Math.round(SLOPE * P / 2) - b)));
    const sum = want.reduce((a, b) => a + b, 0), k = sum ? Math.min(1, (A.h - RM.total) / sum) : 0;
    const extra = want.map(w => Math.floor(w * k)), used = extra.reduce((a, b) => a + b, 0);
    const y0 = A.y + RM.top + Math.floor((A.h - RM.total - used) / 2);
    const Y = m.branches.map((_, r) => y0 + RM.rel[r] + extra.slice(0, r).reduce((a, b) => a + b, 0));
    return { Y, noteY: y0 + RM.noteY };
  }
  // 斜めの線の区間（列のあいだ gap ごと）: 分かれる線は元の点の半列右から、合わさる線は合わさる点の半列手前から、点の真ん中（離れた子の段なら次の列）へ
  // 区間は [始まり, 終わり]。end は区間が真ん中に着く点（その点は線の端なので、へだたりを測らない）
  function slants(m, P, at) {
    const out = m.dots.map(() => []);
    m.dots.forEach(d => d.ins.forEach(x => {
      if (x.kind === 'lane') return;
      const a = at(x.from), b = at(d.id), src = m.dotOf[x.from], next = d.col === src.col + 1;
      if (x.kind === 'merge') out[d.col - 1].push(Object.assign([{ x: b.x - P / 2, y: a.y }, b], { end: d.id }));
      else out[src.col].push(Object.assign([{ x: a.x + P / 2, y: a.y }, next ? b : { x: a.x + P, y: b.y }], { end: next ? d.id : null }));
    }));
    return out;
  }
  // 点と四角のすき間（重なると負。tests/helpers の gapOf と同じ見方）と、区間と四角のすき間（区間を 2px ごとになぞる）
  function pointGap(p, r) {
    const dx = Math.max(r.x - p.x, p.x - (r.x + r.w)), dy = Math.max(r.y - p.y, p.y - (r.y + r.h));
    return dx >= 0 && dy >= 0 ? Math.hypot(dx, dy) : Math.max(dx, dy);
  }
  function segGap([p, q], r) {
    const k = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / 2));
    let g = Infinity;
    for (let j = 0; j <= k; j++) g = Math.min(g, pointGap({ x: p.x + (q.x - p.x) * j / k, y: p.y + (q.y - p.y) * j / k }, r));
    return g;
  }
  // 四角 r を、区間 list から CLEAR 離すのに要る右への寄せ px
  function clearShift(r, list) {
    for (let k = 0; k < NUDGE_MAX; k += 2) if (list.every(sg => segGap(sg, { ...r, x: r.x + k }) >= CLEAR)) return k;
    return NUDGE_MAX;
  }
  // 左寄せの名前・右へ寄せた旗の、さらに右への寄せ（左のあいだの斜めの線が急だと、名前の左の端を点の真ん中にしただけでは線に近い）
  function nudges(m, S, ctx, pl, P, at) {
    const segs = slants(m, P, at), out = {};
    m.dots.forEach(d => {
      const list = d.col ? segs[d.col - 1] : [], c = at(d.id), t = m.tagOf[d.id];
      if (!list.length) return;
      const msgY = c.y + S.rowR[m.row[d.branch]] + ctx.gap;
      if (pl.at[d.id].labelLeft && d.label) out[`${d.id}.msg`] = clearShift({ x: c.x, y: msgY, w: S.msg[d.id].w, h: S.msg[d.id].h }, list);
      if (pl.at[d.id].flagShift && t) {
        const b = S.flag[t.id];
        out[t.id] = clearShift({ x: c.x + FLAG_SHIFT, y: c.y - c.r - ctx.gap - b.h, w: b.w + ctx.depth, h: b.h + ctx.depth }, list);
      }
    });
    return out;
  }
  // 斜めの線が、両隣の列の点・名前・旗（厚みを含む外の四角）から CLEAR 離れているか（線が真ん中に着く点は除く）。boxes は並べた点・名前・旗
  function slantsClear(m, ctx, P, at, boxes) {
    const colOf = id => { const t = m.tags.find(x => x.id === id), d = m.dotOf[t ? t.dot : id.split('.')[0]]; return d ? d.col : -1; };
    const outer = n => (n.kind === 'text' ? n : { x: n.x, y: n.y, w: n.w + ctx.depth, h: n.h + ctx.depth });
    return slants(m, P, at).every((list, i) => list.every(sg => boxes
      .filter(n => [i, i + 1].includes(colOf(n.id)) && n.id !== sg.end && !n.id.endsWith('.note'))
      .every(n => segGap(sg, outer(n)) >= CLEAR)));
  }
  // 並べ方の全部（layout と trace が使う）。名前・旗の寄せは列の間隔と段の高さで決まり、列の間隔は寄せで広がるので、寄せが増えなくなるまで合わせる。
  // そのうえで斜めの線がまわりに近ければ、列の間隔の下限 floor を上げて並べ直す（寄せは増やすだけ・floor は上げるだけなので止まる。
  // 置き場所に入らなくなれば columns が「置き場所に入らない（幅…）」で止める）
  function geometry(m, ctx) {
    const S = measure(m, ctx), pl = placements(m), RM = rowMetrics(S, ctx);
    let nd = {}, floor = 0, X = null, R = null;
    const place = () => { X = columns(m, S, ctx, pl, RM, nd, floor); R = rows(m, ctx, X.P, RM); };
    const at = id => { const d = m.dotOf[id]; return { x: X.cx(d.col), y: R.Y[m.row[d.branch]], r: radius(d) }; };
    const G = () => ({ S, pl, X, Y: R.Y, noteY: R.noteY, at, nd });
    for (let i = 0; i < FIT_ROUNDS; i++) {
      place();
      const next = nudges(m, S, ctx, pl, X.P, at);
      if (Object.keys(next).some(k => next[k] > (nd[k] || 0))) {
        nd = Object.fromEntries(Object.keys({ ...nd, ...next }).map(k => [k, Math.max(nd[k] || 0, next[k] || 0)]));
        continue;
      }
      if (slantsClear(m, ctx, X.P, at, dotNodes(m, S, ctx, G()).concat(flagNodes(m, S, ctx, G())))) break;
      floor = X.P + PITCH_STEP;
    }
    place();
    return G();
  }

  // ---------------------------------------------------------------- 箱
  function laneNodes(m, S, ctx, G) {
    return m.branches.map((b, r) => ({ id: b, kind: 'text', x: ctx.area.x + G.X.off, y: Math.round(G.Y[r] - S.laneH / 2), w: S.laneW, h: S.laneH,
      label: b, size: SIZE.lane, weight: 800, align: 'left', font: 'mono' }));
  }
  // 点（段の色の塗り。合わさった点は行き先の段の色の輪）と、点の下の名前・上の帯の補足
  function dotNodes(m, S, ctx, G) {
    const out = [];
    m.dots.forEach(d => {
      const c = G.at(d.id), tone = m.tone[d.branch], paint = d.type === 'merge' ? { ring: tone } : { fill: tone };
      out.push({ id: d.id, kind: 'box', shape: 'circle', x: c.x - c.r, y: c.y - c.r, w: c.r * 2, h: c.r * 2, ...paint });
      if (d.label) {
        const b = S.msg[d.id], left = G.pl.at[d.id].labelLeft;
        const y = c.y + S.rowR[m.row[d.branch]] + ctx.gap; // 段ごとにそろえる（itemsOf と同じ）
        out.push({ id: `${d.id}.msg`, kind: 'text', x: left ? c.x + (G.nd[`${d.id}.msg`] || 0) : Math.round(c.x - b.w / 2), y, w: b.w, h: b.h,
          label: d.label, sub: d.sub, size: SIZE.msg, ...(left ? { align: 'left' } : {}) });
      }
      if (d.note) {
        const b = S.note[d.id];
        out.push({ id: `${d.id}.note`, kind: 'box', x: Math.round(c.x - b.w / 2), y: G.noteY, w: b.w, h: S.noteH, label: d.note, size: SIZE.note });
      }
    });
    return out;
  }
  // 旗: 点の真上（下の端＝点の上の端−ctx.gap）。上から下りる斜めの線が入る点では右へ寄せる。塗りはどの段の色とも違う色
  function flagNodes(m, S, ctx, G) {
    const used = new Set(Object.values(m.tone)), fill = FLAG_FILLS.find(f => !used.has(f));
    return m.tags.map(t => {
      const c = G.at(t.dot), b = S.flag[t.id], shift = G.pl.at[t.dot].flagShift;
      return { id: t.id, kind: 'box', shape: 'flag', fill, x: shift ? c.x + FLAG_SHIFT + (G.nd[t.id] || 0) : Math.round(c.x - b.w / 2),
        y: c.y - c.r - ctx.gap - b.h, w: b.w, h: b.h, label: t.label, size: SIZE.tag };
    });
  }

  // ---------------------------------------------------------------- 線
  // 斜めに入る線の終わり: 丸の縁の、斜めの線が点の真ん中へ向かう所（左の辺 'l' を、真ん中からの高さ toShift で丸の縁まで寄せる）。
  // 真ん中（toSide 'c'）まで引くと、trace の札が動きの 2/3（線の 85%）で、着く点に重なる（check と fitPacket が止める）
  function rimEnd(v, c) {
    const dx = c.x - v[0], dy = c.y - v[1], l = Math.hypot(dx, dy) || 1;
    return { toSide: 'l', toShift: -c.r * dy / l, toGap: 0 };
  }
  // 段の線（管）: 点の右から出る（gap 0。丸の縁につながる）
  function tubeEdge(m, G, d, x) {
    const e = { id: x.edge, from: x.from, to: d.id, fromSide: 'r', fromGap: 0, arrow: 'none', weight: 'lane' };
    const a = G.at(x.from), b = G.at(d.id), P = G.X.P;
    if (x.kind === 'lane') return { ...e, tone: m.tone[d.branch], toSide: 'l', toGap: 0 };
    if (x.kind === 'merge') { const v = [b.x - P / 2, a.y]; return { ...e, tone: m.tone[m.dotOf[x.from].branch], via: [v], ...rimEnd(v, b) }; }
    // 分かれる線: 半列右で斜めに下りる。子の最初の点が次の列なら点の真ん中へ向かって入り、離れていれば次の列で子の段に着いて横に進み、点の左に入る。
    // 横の部分（点から分かれ目まで）は元の段の色（元の段の線がまだ伸びていない reveal の途中も、枝の色が元の段を走って見えない）
    const v = [a.x + P / 2, a.y], tone = m.tone[d.branch], fork = { ...e, tone, headTone: m.tone[m.dotOf[x.from].branch] };
    if (m.dotOf[d.id].col === m.dotOf[x.from].col + 1) return { ...fork, via: [v], ...rimEnd(v, b) };
    return { ...fork, via: [v, [a.x + P, b.y]], toSide: 'l', toGap: 0 };
  }
  // 柄の線の x（旗を寄せた点では、旗の左の端から FLAG_STEM_IN 内。補足の点線も同じ x で旗に着く）
  function stemX(G, dotId, flag) { return G.pl.at[dotId].flagShift ? flag.x + FLAG_STEM_IN : null; }
  function stemEdge(G, t, flag) {
    const c = G.at(t.dot), sx = stemX(G, t.dot, flag);
    const e = { id: `${t.dot}-${t.id}`, from: t.dot, to: t.id, fromSide: 't', toSide: 'b', fromGap: 0, toGap: 0, arrow: 'none' };
    // 点の側は丸の上の縁に収める（旗をさらに寄せたときは、柄が少し斜めになる）
    return sx == null ? e : { ...e, fromShift: Math.min(sx - c.x, Math.floor(c.r * 0.7)), toShift: sx - (flag.x + flag.w / 2) };
  }
  // 補足の点線: 補足の札の下から、点（旗のある点では旗）の上へまっすぐ下りる
  function noteEdge(m, G, d, note, flag) {
    const c = G.at(d.id), sx = flag ? stemX(G, d.id, flag) : null;
    const e = { id: `${d.id}.note-${d.id}`, from: `${d.id}.note`, to: flag ? flag.id : d.id, fromSide: 'b', toSide: 't', fromGap: 0, toGap: 0,
      arrow: 'none', dotted: true, weight: 'thin' };
    return sx == null ? e : { ...e, fromShift: sx - (note.x + note.w / 2), toShift: sx - (flag.x + flag.w / 2) };
  }
  // 並び順: 補足の点線と柄 → 段をまたぐ線 → 同じ段の線（あとの線が上に描かれる。分かれる線・合わさる線の横の部分は段の線の下に隠れる）
  function edgesOf(m, G, nodes) {
    const by = Object.fromEntries(nodes.map(n => [n.id, n])), cross = [], lanes = [];
    m.dots.forEach(d => d.ins.forEach(x => (x.kind === 'lane' ? lanes : cross).push(tubeEdge(m, G, d, x))));
    const stems = m.tags.map(t => stemEdge(G, t, by[t.id]));
    const notes = m.dots.filter(d => d.note).map(d => noteEdge(m, G, d, by[`${d.id}.note`], m.tagOf[d.id] ? by[m.tagOf[d.id].id] : null));
    return notes.concat(stems, cross, lanes);
  }
  function layout(fig, ctx) {
    const m = read(fig, ctx), G = geometry(m, ctx);
    const nodes = laneNodes(m, G.S, ctx, G).concat(dotNodes(m, G.S, ctx, G), flagNodes(m, G.S, ctx, G));
    return { nodes, edges: edgesOf(m, G, nodes) };
  }

  // ---------------------------------------------------------------- 決まった動き
  // 点 1 つの拍: 入る線が伸びる → 点が出る → 名前（merge は輪の点 → 波紋 → 名前）
  function dotBeat(d) {
    const grows = d.ins.map(x => ({ do: 'grow', on: x.edge, dur: x.kind === 'lane' ? DUR.grow : DUR.cross }));
    const t = grows.length ? Math.max(...grows.map(g => g.dur)) - 0.1 : 0;
    const items = grows.concat([{ do: 'pop', on: d.id, at: t }]);
    if (d.type === 'merge') items.push({ do: 'ripple', on: d.id, at: t + 0.15 });
    if (d.label) items.push({ do: 'pop', on: `${d.id}.msg`, at: t + (d.type === 'merge' ? 0.3 : 0.15) });
    return { items, gap: t + (d.type === 'merge' ? 0.45 : 0.2) };
  }
  // 補足の拍: 札が出る → 点線が下へ伸びる → 点に波紋
  function noteBeat(d) {
    return { items: [{ do: 'pop', on: `${d.id}.note` }, { do: 'grow', on: `${d.id}.note-${d.id}`, at: 0.25, dur: DUR.note },
      { do: 'ripple', on: d.id, at: 0.25 + DUR.note }], gap: 0.7 };
  }
  // 旗の拍: 柄が点から上へ伸びて旗が出る
  function tagBeat(t) {
    return { items: [{ do: 'grow', on: `${t.dot}-${t.id}`, dur: DUR.stem }, { do: 'pop', on: t.id, at: DUR.stem - 0.05 }], gap: 0.45 };
  }
  // 根の段の名前 → 出来事の順（branch は段の名前・commit と merge は点・tag は旗）。出来事の無い段の名前は最初に出す。
  // 補足は点のあと（旗のある点の補足は、点線が着く旗のあと）
  function reveal(fig, parts, opt, ctx) {
    const m = read(fig, ctx), named = new Set([m.branches[0]].concat(m.events.filter(e => e.type === 'branch').map(e => e.branch)));
    const beats = [{ items: [m.branches[0]].concat(m.branches.filter(b => !named.has(b))).map(b => ({ do: 'pop', on: b })), gap: 0.35 }];
    m.events.forEach(ev => {
      if (ev.type === 'branch') beats.push({ items: [{ do: 'pop', on: ev.branch }], gap: 0.3 });
      else if (ev.type === 'tag') {
        beats.push(tagBeat(ev));
        if (m.dotOf[ev.dot].note) beats.push(noteBeat(m.dotOf[ev.dot]));
      } else {
        beats.push(dotBeat(ev));
        if (ev.note && !m.tagOf[ev.id]) beats.push(noteBeat(ev));
      }
    });
    return beats;
  }
  function tracedDots(m, fig, opt, ctx) {
    let dots = m.dots;
    if (opt.branch != null) {
      if (!m.branches.includes(opt.branch)) ctx.fail(`trace の branch「${opt.branch}」は段の名前（${m.branches.join('・')}）`);
      dots = dots.filter(d => d.branch === opt.branch);
    }
    if (opt.to != null) {
      const k = String(ctx.local(String(opt.to))), end = m.dots.find(d => d.id === k);
      if (!end) ctx.fail(`trace の to「${opt.to}」は点の名前（${m.dots.map(d => `${fig.id}.${d.id}`).join('・')}）`);
      // その点と祖先だけ（時間の列で前でも、分かれたあとのほかの段の点は、その点の履歴ではないので光らせない）
      const keep = ancestorsOf(m.dots, end.id).add(end.id);
      dots = dots.filter(d => keep.has(d.id));
    }
    if (!dots.length) ctx.fail('trace でたどる点が無い（branch と to を見直す）');
    return dots;
  }
  // trace の札（既定はアイコン arrow）。text・icon は空でない文字（数などを黙って札にしない）
  function token(opt, ctx) {
    ['text', 'icon'].forEach(k => { if (opt[k] != null && (typeof opt[k] !== 'string' || !opt[k])) ctx.fail(`trace の ${k}（札の${k === 'text' ? '字' : 'アイコンの名前'}）は文字（「${opt[k]}」）`); });
    return { tone: 'lime', ...(opt.text ? { text: opt.text } : {}), ...(opt.icon || !opt.text ? { icon: opt.icon || 'arrow' } : {}) };
  }
  // 時間の順に: 光った点から入る線を札が進み、線が光る → 点に波紋、点が光る（tech の done は ink と同じ色で、字の無い点には ✓ も出ないので active。
  // 線と点の色は段の色のまま〈tone・fill・ring は状態で変わらない〉で、光〈縁と外の淡い光・光の輪〉で示す）
  function trace(fig, parts, opt, ctx) {
    const tok = token(opt, ctx), m = read(fig, ctx), dots = tracedDots(m, fig, opt, ctx), lit = new Set(), beats = [];
    const walked = new Set(dots.map(d => d.id)), X = geometry(m, ctx).X;
    // 点の間隔が上限のときは、area を広げても線は伸びない（効く直し方だけを出す）
    const fix = X.capped ? `点の間隔は上限の約 ${X.P}px で、area を広げても線は伸びない。text を省いてアイコンだけにするか、札の字を短くする` : undefined;
    ctx.fitPacket(parts, dots.flatMap(d => d.ins.filter(x => walked.has(x.from)).map(x => x.edge)), tok, { fix });
    dots.forEach(d => {
      const ins = d.ins.filter(x => lit.has(x.from));
      if (ins.length) {
        beats.push({ items: ins.flatMap(x => [{ do: 'packet', on: x.edge, dur: DUR.packet, ...tok }, { do: 'grow', on: x.edge, dur: DUR.packet }, { do: 'set', on: x.edge, to: 'active' }]), gap: DUR.packet });
      }
      beats.push({ items: [{ do: 'ripple', on: d.id }, { do: 'set', on: d.id, to: 'active', at: 0.2 }], gap: 0.5 });
      lit.add(d.id);
    });
    return beats;
  }

  global.EP.figures.register('gitgraph', { keys: ['branches', 'events'], traceKeys: ['to', 'branch', 'text', 'icon'], layout, reveal, trace });
})(typeof window !== 'undefined' ? window : globalThis);
