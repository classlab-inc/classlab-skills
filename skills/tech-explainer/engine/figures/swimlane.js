/* 図の型 swimlane（スイムレーン／BPMN）。プール＝枠、レーン＝枠の中の横の帯（左端に名前）、箱はレーンと列の交わる所。記号は BPMN の決まりに合わせる。
 * 表し方は元の tech（slidegen の swimlane。trial-types/01.png）に合わせる: 枠と区切りは細い灰の線（流れの線より弱く）、線の札は線の横の字（線を切らない）、
 * いちばん下に薄い灰で塗ったデータの帯（dataLane）、「変わる」の札、別のレーンへは横に出て上（下）から入る線を先に使う。
 * データ: lanes: ['エンジニア', 'AI', { label: 'GitHub', pool: '外' }]（2〜4 個。上から順。pool を書いたレーンは別のプール〈外の人や仕組み〉。同じ pool は続けて書く）
 *         dataLane: 'データ'（任意。lanes の最後に続く 1 本のデータ〈システム〉の帯。同じプールのいちばん下で、薄い灰で塗る。nodes の lane に名前を書ける）
 *         changeTag: '変わる'（任意。changed の箱の札の字。既定「変わる」）
 *         nodes: [{ id: 'ok', label: '足りた？', lane: 'AI', col: 4, type: 'decision', sub, changed }]（2〜12 個。id は必須。lane はレーンの名前か 1 始まりの番号、col は 1〜8）
 *           type: process（既定。タスク＝角丸の箱）・start（開始のイベント＝細い線の丸）・end（終了のイベント＝太い線の丸）・
 *                 decision（排他のゲートウェイ＝ひし形の中に ✕）・parallel（並行のゲートウェイ＝ひし形の中に ＋）・store（データの保管所＝既定は円柱）・
 *                 data（データ＝左右が開いた長方形〈上下 2 本の線だけ〉。元の試し 01 の「申込記録」と slidegen の swimShape。線・札の扱いは store と同じ）
 *           shape: 'cylinder' | 'open'（store・data だけ。その箱の保管所の形。下の storeShape に勝つ）
 *         storeShape: 'cylinder'（既定。BPMN のデータの保管所の円柱）| 'open'（左右が開いた横長の長方形。元の tech・DFD の形）。
 *           図の type: 'store' の形をまとめて決める（type: 'data' は既定が open のまま。箱ごとに shape で変える）
 *           丸とひし形の label は形の下に書く（線が下から出入りするときは上。名前は省ける）。sub は process・store だけ
 *           changed: true（process・store だけ）で箱の右上に「変わる」の札（強調の色）。As-Is・To-Be は step の status で出す（下の場面のコメント）
 *         edges: [{ from: 'ok', to: 'think', label: 'いいえ', route: 'above' }]（1〜14 本。route: above・below＝同じレーンの戻りの線を帯の上側・下側に通す）
 * 記号の決まり（BPMN 2.0）: 開始のイベントへ順番の流れは入らない・終了のイベントから順番の流れは出ない・ゲートウェイはメッセージフローを
 *     つながない（どれもエラー。別のプールからのメッセージは開始のイベントへ入れてよく、保管所への点線は開始・終了のイベントにもつなげる）
 * 線: 同じプールの中は順番の流れ（シーケンスフロー）で、レーンをまたいでも実線の矢印。点線は、別のプールとのやり取り（メッセージフロー）と、
 *     データの保管所（store・data）への線・保管所からの線（データの関連付け〈data association〉。矢印はそのまま）で、自動で決まる
 *     （dashed・dotted は書けない）。同じレーンの前へ進む線は横にまっすぐ、戻る線（と間に箱のある線）は帯の上側（なければ下側）、
 *     同じ列は縦にまっすぐ、ほかは直角に 1 回曲げる（横に出て上〈下〉から入る形を先に試す）。route を書いた線から先に通し、通せなければ前の線の通し方を変えて探す
 *     1 つの辺: 出る線は 1 本だけ。箱（process・store）の上と下の辺には入る線を 2 本まで（左から来る線は左、右から来る線と戻りの線は右に寄せる。
 *     まっすぐの縦の線は寄せられないので 1 本）。丸・ひし形の辺は 1 本で、名前のある丸・ひし形は上か下を名前のために空ける。
 *     「変わる」の札のある箱の上の辺は 1 本で、札を避けて左に寄せる
 *     札: 線の横の枠の無い字（labelPos。線を切らない）。横の線は上（ふさがれば下）、縦の線は右（ふさがれば左）、折れ線は横の部分の上（横の部分が
 *     札より短ければ縦の部分の右）、戻りの線は横の部分の上（下側を通る線は下）。箱・名前・区切りの線・ほかの線と札から 8px 離す
 * 名前: 箱 pool.1〜（プールの枠）・band.N（データの帯。N はそのレーンの番号）・lane.1〜（レーンの名前の字）・<id>（箱）・<id>.name（丸とひし形の名前）
 *       線 <from>-<to>・div.1〜（レーン 1 の下の区切りの線）。区切りの線の両端は見えない点（div.1.l・div.1.r）
 *       （id に - があって、線の名前 <from>-<to> がほかの線・箱の名前と同じになるときはエラー）
 *       （区切りを枠ではなく線にするのは、レーンをまたぐ印〈packet〉が枠の線にかからないように。check の「動きの途中の重なり」）
 * 決まった動き: reveal＝プールの枠 → 区切りの線（灰）が伸びてレーンの名前が出る（データの帯は最後のレーンの名前と一緒に）→ 列の順に（同じ列は上から）
 *                     線が伸びて箱が出る（戻りの線は、戻る元の箱のあと。線の横の札は線が札の所まで伸びてから出る〈engine〉）→「変わる」の箱に列の順に波紋
 *               trace＝開始の丸から印（packet）が進む。排他のゲートウェイでは 1 本へ（choose: { '<図>.ok': '<図>.answer' } で選ぶ。既定は edges に先に書いた線）、
 *                     並行のゲートウェイ（と線が 2 本以上出る箱）では全部へ分かれ、並行の合流は全部そろってから 1 つで進む。前に通った箱へ戻ったら、そこで止まる。
 *                     データの保管所への線と、別のプールへの点線は通らない（印はプールの中だけを進む）。通った線は active（印と一緒に光って伸び、
 *                     光ったまま残る。線の横の札では印を消さずに通しで進む）、通った箱は done（✓）、止まった所は active、
 *                     ひし形は波紋だけ。from・to・choose・text・icon（札の字が線に収まらない〈動きの途中で箱に重なる〉ときはエラー）。
 *                     印は ease: 'out'（速く出て、着く箱の手前でゆっくり止まる。短い線でも、動きの途中の 1/3・2/3 で出た箱に重ならない）
 * 札がレーンの区切りの線・プールの枠にかかるなら、そのレーンの箱の行を下げて（または下を空けて）離す（高さが足りなければエラー）
 * レーンの高さは、area に入るなら全部いちばん高いレーンにそろえる（入らなければ中身の高さのまま）
 */
(function (global) {
  'use strict';
  const MAX = { lanes: 4, nodes: 12, edges: 14, col: 8, push: 12, inOnSide: 2, search: 20000 }; // push: 札を線から離すためにレーンを広げ直す回数の上限
  // search: 線の通し方を探す手の数の上限（14 本 × 候補 3 でも、空いていない候補はすぐ外れるので、ふつうは数十手で済む）
  const SIZE = { task: 26, store: 24, gate: 28, name: 24, lane: 28 };   // 字の大きさ px（gate はひし形の中の ✕・＋。lane は箱の字 26px より大きく〈元の絵〉）
  const MIN = { taskW: 150, taskH: 76, storeW: 140, col: 40 };          // 箱の幅・高さの下限、空の列の幅
  const ASCII = 0.7;                                                    // 名前の字の幅の見積もり（半角 1 字＝0.7 字。units の 0.5 より広く出る）
  const EVENT = 60;                                                     // 開始・終了の丸の直径 px
  const NAME = { h: 36, gap: 8, pad: 12 };                              // 丸・ひし形の名前（字の箱の高さ・形とのあいだ・幅の余裕）
  const LANE = { padX: 16, padY: 16, poolGap: 56, nameH: 40, extraMax: 60 }; // 枠・区切りの内側の余白・プールのあいだ・名前の字の高さ・広げすぎの上限
  const GAP_X = { min: 56, max: 160 };                                  // 列のあいだ（矢印が見える長さ〜広げすぎの上限）
  const LABEL = { clear: 8, arrow: 14, slack: 2 };                      // 札と箱・線・区切りのあいだ・矢印で線が縮む分・英大文字の余裕
  const CHANNEL = 32;                                                   // 札の無い戻りの線の通り道の高さ（線は真ん中）
  const SHIFT = { k: 4, max: 32 };                                      // 1 つの辺に入る 2 本を寄せる量: ±min(箱の幅/4, 32)
  // 「変わる」の札（engine.css の .nd .tag: 高さ 46 で上へ 23 はみ出す・字 24px＋左右の余白 18 と縁 3。tagPos right は右から 24px）。
  // line: 札の左を通る線の矢印の半分の幅（lib の ARROW_W 11）＋札とのあいだ 8
  const TAG = { up: 23, size: 24, pad: 42, right: 24, clear: 8, line: 19, margin: 24, text: '変わる' };
  // データの帯は、プールの枠の内側に左右と下を inset px 空けて置く（check は枠の中の枠も「囲む枠の内側の線から 16px」を見るので、
  // 元の絵の枠いっぱいの帯にはできない。engine に帯の例外ができたら 0 にする）。帯の中の箱も帯の線から 16px 空ける
  const BAND = { inset: 16, pop: 0.5 };
  // データの帯があるときは、レーンの名前を全部 inset だけ右へ（帯の中の名前が帯の左の線に付かない。名前の左の端はそろえる）
  const nameIn = d => (d.lanes.some(l => l.data) ? BAND.inset : 0);
  const BEAT = { pool: 0.3, lane: 0.25, node: 0.45, back: 0.9, start: 0.6, run: 0.8, wave: 1.0, ripple: 0.3 };
  const KINDS = ['process', 'start', 'end', 'decision', 'parallel', 'store', 'data'];
  const GLYPH = { decision: '✕', parallel: '＋' };
  const NODE_KEYS = ['id', 'label', 'sub', 'lane', 'col', 'type', 'changed', 'shape'], EDGE_KEYS = ['from', 'to', 'label', 'route'], ROUTES = ['above', 'below'];
  const ID = /^[^\s.+]+$/, RESERVED = ['pool', 'lane', 'div', 'band'];
  const even = v => Math.ceil(v / 2) * 2;
  const sum = a => a.reduce((x, y) => x + y, 0);
  const isGate = n => n.kind === 'decision' || n.kind === 'parallel';
  const isEvent = n => n.kind === 'start' || n.kind === 'end';
  // 保管所の形（資料によって選ぶ。2026-12-09 user「可変にして資料によるやろ」）: cylinder は BPMN のデータの保管所の円柱、
  // open は左右が開いた長方形（元の試し 01・slidegen の openRect「円柱にしない」）。箱の shape → 図の storeShape（store だけ）→ type の既定の順
  const STORE_SHAPES = ['cylinder', 'open'];
  const storeShape = n => (n.open ? 'open' : 'cylinder');
  const isBoxy = n => n.kind === 'process' || n.kind === 'store';
  const isLoop = r => r.kind === 'above' || r.kind === 'below';
  const textW = (s, size) => Math.ceil(Array.from(String(s)).reduce((a, ch) => a + (ch.codePointAt(0) <= 0x7e ? ASCII : 1), 0) * size);
  const HALF = 0.6;                                                     // 箱の中の半角の字の幅の見積もり（units の 0.5 より実際は広い）
  const halfExtra = (label, size) => Math.ceil(Array.from(String(label || '')).filter(ch => ch.codePointAt(0) <= 0x7e).length * (HALF - 0.5) * size);
  // 線の横の札の大きさ（lib の SIDE_LABEL: 字 24px・縁取り 8px・高さ 32・線から 26px。engine.css の .elabel.side）。lib は実行のときに読む
  const sideLabel = () => global.EP.lib.SIDE_LABEL;
  const labelW = s => textW(s, sideLabel().size) + sideLabel().pad + LABEL.slack;
  const tagW = (s, ctx) => Math.ceil(ctx.units(s) * TAG.size + TAG.pad);

  // ---------------------------------------------------------------- データの検証
  function readLanes(fig, ctx) {
    if (!Array.isArray(fig.lanes) || fig.lanes.length < 2) ctx.fail(`lanes（レーンの名前の配列。2〜${MAX.lanes} 個）が要る`);
    ctx.limit('lanes', fig.lanes, MAX.lanes);
    const lanes = fig.lanes.map((v, i) => {
      const o = typeof v === 'string' ? { label: v } : v;
      if (!o || typeof o !== 'object' || typeof o.label !== 'string' || !o.label) ctx.fail(`lanes[${i}] は名前の文字か { label, pool }`);
      Object.keys(o).forEach(k => { if (k !== 'label' && k !== 'pool') ctx.fail(`lanes[${i}] の知らない項目「${k}」（label・pool）`); });
      return { label: o.label, pool: o.pool == null ? null : String(o.pool) };
    });
    lanes.forEach((l, i) => {
      if (lanes.findIndex(x => x.label === l.label) !== i) ctx.fail(`lanes の名前「${l.label}」が重なる`);
      if (i > 0 && l.pool !== lanes[i - 1].pool && lanes.slice(0, i - 1).some(x => x.pool === l.pool)) ctx.fail(`lanes[${i}]: 同じプール（pool）のレーンは続けて書く`);
    });
    return lanes.concat(readDataLane(fig, lanes, ctx));
  }
  // データ（システム）の帯: lanes の最後に続く 1 本（同じプールのいちばん下）。元の絵の「CRM」の帯
  function readDataLane(fig, lanes, ctx) {
    if (fig.dataLane == null) return [];
    if (typeof fig.dataLane !== 'string' || !fig.dataLane) ctx.fail(`dataLane（データの帯の名前）は文字（${JSON.stringify(fig.dataLane)}）`);
    if (lanes.some(l => l.label === fig.dataLane)) ctx.fail(`dataLane の名前「${fig.dataLane}」が lanes の名前と重なる`);
    return [{ label: fig.dataLane, pool: lanes[lanes.length - 1].pool, data: true }];
  }
  function readChangeTag(fig, ctx) {
    if (fig.changeTag == null) return TAG.text;
    if (typeof fig.changeTag !== 'string' || !fig.changeTag) ctx.fail(`changeTag（changed の箱の札の字）は文字（${JSON.stringify(fig.changeTag)}）`);
    return fig.changeTag;
  }
  function laneIndex(v, lanes) {
    if (Number.isInteger(v)) return v >= 1 && v <= lanes.length ? v - 1 : -1;
    return lanes.findIndex(l => l.label === v);
  }
  function readNode(b, i, lanes, figShape, ctx) {
    if (!b || typeof b !== 'object') ctx.fail(`nodes[${i}] は { id, label, lane, col, type }`);
    Object.keys(b).forEach(k => { if (!NODE_KEYS.includes(k)) ctx.fail(`nodes[${i}] の知らない項目「${k}」（${NODE_KEYS.join('・')}）`); });
    if (typeof b.id !== 'string' || !ID.test(b.id) || RESERVED.includes(b.id)) ctx.fail(`nodes[${i}] に id（線でつなぐ名前。点・空白・+ を含まない文字。${RESERVED.join('・')} は使えない）が要る`);
    const type = b.type == null ? 'process' : b.type;
    if (!KINDS.includes(type)) ctx.fail(`nodes[${i}] の type「${type}」は無い（${KINDS.join('・')}）`);
    const lane = laneIndex(b.lane, lanes);
    if (lane < 0) ctx.fail(`nodes[${i}] の lane「${b.lane}」がレーンに無い（${lanes.map(l => l.label).join('・')} か 1〜${lanes.length}）`);
    if (!Number.isInteger(b.col) || b.col < 1 || b.col > MAX.col) ctx.fail(`nodes[${i}] の col は 1〜${MAX.col} の整数（${JSON.stringify(b.col)}）`);
    const kind = type === 'data' ? 'store' : type;
    const boxy = kind === 'process' || kind === 'store';
    if (boxy && (typeof b.label !== 'string' || !b.label)) ctx.fail(`nodes[${i}]（${b.id}）に label（箱の字）が要る`);
    if (!boxy && b.label != null && (typeof b.label !== 'string' || !b.label)) ctx.fail(`nodes[${i}]（${b.id}）の label は文字`);
    if (!boxy && b.sub != null) ctx.fail(`nodes[${i}]（${b.id}）: sub は箱（process・store）だけ`);
    if (b.sub != null && typeof b.sub !== 'string') ctx.fail(`nodes[${i}]（${b.id}）: sub（箱の小さい字）は文字（「${b.sub}」）`);
    if (b.changed != null && typeof b.changed !== 'boolean') ctx.fail(`nodes[${i}]（${b.id}）: changed は true か false（${JSON.stringify(b.changed)}）`);
    if (b.changed && !boxy) ctx.fail(`nodes[${i}]（${b.id}）: changed（「変わる」の札）は箱（process・store）だけ（丸・ひし形には札を付けない）`);
    return { id: b.id, label: b.label, sub: b.sub, lane, col: b.col, kind, changed: !!b.changed, open: readShape(b, i, type, kind, figShape, ctx) === 'open' };
  }
  // 保管所の形（箱の shape が先、次に図の storeShape〈type store だけ〉、なければ type の既定〈store は円柱・data は開いた長方形〉）
  function readShape(b, i, type, kind, figShape, ctx) {
    if (b.shape == null) return type === 'data' ? 'open' : figShape;
    if (kind !== 'store') ctx.fail(`nodes[${i}]（${b.id}）: shape は保管所（type: 'store'・'data'）だけに書ける（${STORE_SHAPES.join('・')}）`);
    if (!STORE_SHAPES.includes(b.shape)) ctx.fail(`nodes[${i}]（${b.id}）の shape は ${STORE_SHAPES.join('・')}（「${b.shape}」）`);
    return b.shape;
  }
  function readStoreShape(fig, ctx) {
    if (fig.storeShape == null) return 'cylinder';
    if (!STORE_SHAPES.includes(fig.storeShape)) ctx.fail(`storeShape（保管所の形）は ${STORE_SHAPES.join('・')}（「${fig.storeShape}」。cylinder は円柱、open は左右が開いた長方形）`);
    return fig.storeShape;
  }
  function readNodes(fig, lanes, ctx) {
    if (!Array.isArray(fig.nodes) || fig.nodes.length < 2) ctx.fail(`nodes（箱の配列。2〜${MAX.nodes} 個）が要る`);
    ctx.limit('nodes', fig.nodes, MAX.nodes);
    const figShape = readStoreShape(fig, ctx);
    const nodes = fig.nodes.map((b, i) => readNode(b, i, lanes, figShape, ctx));
    const byId = Object.create(null), cell = Object.create(null);
    nodes.forEach((n, i) => {
      if (byId[n.id]) ctx.fail(`nodes[${i}] の id「${n.id}」が重なる（箱の id は 1 つずつ）`);
      const k = `${n.lane}:${n.col}`;
      if (cell[k]) ctx.fail(`nodes の ${cell[k]} と ${n.id} が同じ所（${lanes[n.lane].label} の ${n.col} 列）にある`);
      byId[n.id] = n;
      cell[k] = n.id;
    });
    return { nodes, byId };
  }
  function readEdge(e, i, d, ctx) {
    if (!e || typeof e !== 'object') ctx.fail(`edges[${i}] は { from, to, label, route }`);
    const where = `edges[${i}]（${e.from} → ${e.to}）`;
    if ('dashed' in e || 'dotted' in e) ctx.fail(`${where}: 点線は書かない（同じプールの中はレーンをまたいでも実線。別のプールとのやり取りは lanes に pool を書くと、データの保管所への線は type: 'store' にすると、自動で点線になる）`);
    Object.keys(e).forEach(k => { if (!EDGE_KEYS.includes(k)) ctx.fail(`${where} の知らない項目「${k}」（${EDGE_KEYS.join('・')}）`); });
    ['from', 'to'].forEach(k => { if (!d.byId[e[k]]) ctx.fail(`edges[${i}] の ${k}「${e[k]}」という箱が無い（${Object.keys(d.byId).join('・')}）`); });
    if (e.from === e.to) ctx.fail(`${where}: 同じ箱へ戻る線は描けない`);
    if (e.label != null && (typeof e.label !== 'string' || !e.label)) ctx.fail(`${where}: label は文字`);
    if (e.route != null && !ROUTES.includes(e.route)) ctx.fail(`${where}: route は above か below（${JSON.stringify(e.route)}）`);
    const A = d.byId[e.from], B = d.byId[e.to];
    if (e.route != null && A.lane !== B.lane) ctx.fail(`${where}: route（above・below）は同じレーンの中の線だけ`);
    // message: 別のプールとのやり取り（メッセージフロー）。data: データの保管所との線（データの関連付け）。どちらも点線で、trace は通らない
    const message = d.lanes[A.lane].pool !== d.lanes[B.lane].pool, data = A.kind === 'store' || B.kind === 'store';
    checkSymbols(A, B, message, data, where, ctx);
    return { from: e.from, to: e.to, label: e.label, route: e.route, message, data };
  }
  // BPMN 2.0 の記号の決まり: 開始のイベントへ順番の流れは入らない・終了のイベントから順番の流れは出ない・ゲートウェイはメッセージフローをつながない
  // （順番の流れ＝同じプールの中の、保管所につながらない線。別のプールからのメッセージは開始へ入れてよい〈メッセージの開始〉）
  function checkSymbols(A, B, message, data, where, ctx) {
    const flow = !message && !data;
    if (flow && B.kind === 'start') ctx.fail(`${where}: 開始のイベント（${B.id}）へ順番の流れは入れられない（開始は流れの最初。戻る先は次の箱にする）`);
    if (flow && A.kind === 'end') ctx.fail(`${where}: 終了のイベント（${A.id}）から線は出せない（ほかの箱を終わりにするか、type を process にする）`);
    const gate = message && [A, B].find(isGate);
    if (gate) ctx.fail(`${where}: ゲートウェイ（${gate.id}）は別のプールとのメッセージフローをつながない（メッセージはタスクかイベントから送る）`);
  }
  function read(fig, ctx) {
    const lanes = readLanes(fig, ctx);
    const d = { lanes, changeTag: readChangeTag(fig, ctx), ...readNodes(fig, lanes, ctx) };
    if (!Array.isArray(fig.edges) || !fig.edges.length) ctx.fail(`edges（線の配列。1〜${MAX.edges} 本）が要る`);
    if (fig.edges.length > MAX.edges) ctx.fail(`edges は ${MAX.edges} 本まで（${fig.edges.length} 本ある）`);
    const edges = fig.edges.map((e, i) => readEdge(e, i, d, ctx));
    edges.forEach((e, i) => { if (edges.findIndex(x => x.from === e.from && x.to === e.to) !== i) ctx.fail(`edges の ${e.from} → ${e.to} が 2 本ある（1 本にする）`); });
    // 線の名前（<from>-<to>）が、ほかの線・箱の名前と同じにならないか（a→b-c と a-b→c は同じ「a-b-c」）
    const owner = new Map(d.nodes.map(n => [n.id, `箱 ${n.id}`]));
    edges.forEach((e, i) => {
      const id = `${e.from}-${e.to}`;
      if (owner.has(id)) ctx.fail(`edges[${i}]（${e.from} → ${e.to}）: 線の名前「${id}」が、${owner.get(id)}の名前と同じになる（線の名前は <from>-<to>。箱の id に - を使わない）`);
      owner.set(id, `${e.from} → ${e.to} の線`);
    });
    return { ...d, edges };
  }

  // ---------------------------------------------------------------- 線の通し方（升目の上で決める）
  // 候補: { kind, fs, ts（出る辺・入る辺）, cells（通る升目。空いていること）, chan（戻りの線の通り道） }。先に空いている候補を使う
  const span = (a, b) => Array.from({ length: Math.max(0, Math.abs(b - a) - 1) }, (_, k) => Math.min(a, b) + k + 1);
  function loopOf(A, B, side) {
    const t = side === 'above' ? 't' : 'b';
    return { kind: side, fs: t, ts: t, cells: [], chan: { lane: A.lane, side, lo: Math.min(A.col, B.col), hi: Math.max(A.col, B.col) } };
  }
  // 別のレーンへは、横に出て行き先の真上（真下）で曲がり、上（下）の辺に入る形（hv）を先に試す（元の tech の絵。縦に出て横から入る vh は次）
  function candidates(A, B, e) {
    if (e.route) return [loopOf(A, B, e.route)];
    const right = B.col > A.col, down = B.lane > A.lane;
    if (A.lane === B.lane) {
      if (!right) return [loopOf(A, B, 'above'), loopOf(A, B, 'below')];
      return [{ kind: 'h', fs: 'r', ts: 'l', cells: span(A.col, B.col).map(c => [A.lane, c]) }, loopOf(A, B, 'below'), loopOf(A, B, 'above')];
    }
    const v = down ? ['b', 't'] : ['t', 'b'], h = right ? ['r', 'l'] : ['l', 'r'];
    const lanesBetween = span(A.lane, B.lane);
    if (A.col === B.col) return [{ kind: 'v', fs: v[0], ts: v[1], cells: lanesBetween.map(l => [l, A.col]) }];
    return [
      { kind: 'hv', fs: h[0], ts: v[1], cells: span(A.col, B.col).map(c => [A.lane, c]).concat([[A.lane, B.col]], lanesBetween.map(l => [l, B.col])) },
      { kind: 'vh', fs: v[0], ts: h[1], cells: lanesBetween.map(l => [l, A.col]).concat([[B.lane, A.col]], span(A.col, B.col).map(c => [B.lane, c])) },
    ];
  }
  // 1 つの辺の使い方（used: '<id>:<辺>' → [{ dir: 'in'|'out', kind }]）。出る線は 1 本だけ。箱の上下の辺は入る線を 2 本まで
  // （まっすぐの縦の線 v は端を寄せられないので分けない。「変わる」の札のある箱の上は札を避けるので 1 本）。丸・ひし形の辺は 1 本
  function sideOk(n, side, dir, kind, used) {
    const u = used.get(`${n.id}:${side}`);
    if (!u) return true;
    const vertical = side === 't' || side === 'b';
    return isBoxy(n) && vertical && dir === 'in' && kind !== 'v' && u.length < MAX.inOnSide &&
      u.every(x => x.dir === 'in' && x.kind !== 'v') && !(n.changed && side === 't');
  }
  // 名前のある丸・ひし形は、名前を置く上か下のどちらかを空けておく（両方ふさぐと名前を置けない）
  const nameRoom = (n, used) => !(n.label && (isEvent(n) || isGate(n))) || !used.has(`${n.id}:t`) || !used.has(`${n.id}:b`);
  // 線の形を升目の座標（x＝列・y＝レーンの番号。戻りの線の通り道は帯の上下 0.4）で表す。2 本が交わるか（縦と横の部分が、両端を除いた所で交わる）
  function pathOf(c, A, B) {
    const a = [A.col, A.lane], b = [B.col, B.lane];
    if (c.kind === 'hv') return [a, [B.col, A.lane], b];
    if (c.kind === 'vh') return [a, [A.col, B.lane], b];
    if (!isLoop(c)) return [a, b];
    const y = A.lane + (c.kind === 'above' ? -0.4 : 0.4);
    return [a, [A.col, y], [B.col, y], b];
  }
  const segs = p => p.slice(1).map((q, k) => [p[k], q]);
  const inside = (v, a, b) => v > Math.min(a, b) + 1e-6 && v < Math.max(a, b) - 1e-6;
  const cross = (h, v) => h[0][1] === h[1][1] && v[0][0] === v[1][0] && inside(v[0][0], h[0][0], h[1][0]) && inside(h[0][1], v[0][1], v[1][1]);
  const crosses = (p, q) => segs(p).some(s => segs(q).some(t => cross(s, t) || cross(t, s)));
  const take = (used, key, x) => used.set(key, (used.get(key) || []).concat([x]));
  const drop = (used, key) => { const u = used.get(key).slice(0, -1); if (u.length) used.set(key, u); else used.delete(key); };
  // 線を書いた順（route のある線が先）に、候補を前から試す（ほかの線と交わる候補は使わない）。行き止まりになったら、前の線の候補を次に変えて探し直す（深さ優先）。
  // どう並べても通せないときは、いちばん先まで進めたときに通せなかった線の名前で止める
  function routeAll(d, ctx) {
    const occ = new Set(d.nodes.map(n => `${n.lane}:${n.col}`)), used = new Map(), chans = [], picks = [], paths = [];
    const clash = c => chans.some(o => o.lane === c.lane && o.side === c.side && c.lo <= o.hi && o.lo <= c.hi);
    const order = d.edges.map((e, i) => i).sort((a, b) => (d.edges[a].route ? 0 : 1) - (d.edges[b].route ? 0 : 1) || a - b);
    let budget = MAX.search, deepest = 0;
    const fits = (c, A, B) => c.cells.every(([l, col]) => !occ.has(`${l}:${col}`)) && !(c.chan && clash(c.chan)) &&
      sideOk(A, c.fs, 'out', c.kind, used) && sideOk(B, c.ts, 'in', c.kind, used) && !paths.some(p => crosses(p, pathOf(c, A, B)));
    const step = k => {
      if (k === order.length) return true;
      if (--budget < 0) return false;
      deepest = Math.max(deepest, k);
      const i = order[k], e = d.edges[i], A = d.byId[e.from], B = d.byId[e.to];
      for (const c of candidates(A, B, e)) {
        if (!fits(c, A, B)) continue;
        take(used, `${A.id}:${c.fs}`, { dir: 'out', kind: c.kind });
        take(used, `${B.id}:${c.ts}`, { dir: 'in', kind: c.kind });
        if (c.chan) chans.push(c.chan);
        paths.push(pathOf(c, A, B));
        picks[i] = c;
        if (nameRoom(A, used) && nameRoom(B, used) && step(k + 1)) return true;
        paths.pop();
        if (c.chan) chans.pop();
        drop(used, `${B.id}:${c.ts}`);
        drop(used, `${A.id}:${c.fs}`);
      }
      return false;
    };
    if (!step(0)) {
      const i = order[deepest], e = d.edges[i];
      // 直し方に omit は書かない（omit は並べた後に当たるので、omit してもこのエラーで止まる。2026-12-09 のレビュー types-10）
      ctx.fail(`edges[${i}]（${e.from} → ${e.to}）の線を通せない（間の升目に箱があるか、つなぐ辺がほかの線で埋まっている〈名前のある丸・ひし形は上か下を名前のために空ける〉。col を変えるか、この線を edges から外して、場面の edges に via を書いて自分で引く）`);
    }
    return { routes: d.edges.map((e, i) => ({ ...e, ...picks[i], lane: d.byId[e.from].lane })), used };
  }
  // 丸・ひし形の名前は、線のつかない側（下を先に）。同じレーンの名前は、できれば同じ側にそろえる（帯が低くて済む）
  function nameSides(d, used, ctx) {
    const named = d.nodes.filter(n => (isEvent(n) || isGate(n)) && n.label);
    const free = (n, s) => !used.has(`${n.id}:${s}`);
    const side = Object.create(null);
    d.lanes.forEach((_, li) => {
      const ns = named.filter(n => n.lane === li);
      const common = ['b', 't'].find(s => ns.every(n => free(n, s)));
      ns.forEach(n => {
        side[n.id] = common || ['b', 't'].find(s => free(n, s));
        if (!side[n.id]) ctx.fail(`nodes の ${n.id} は上と下の両方に線がつくので、名前「${n.label}」を置けない（label を省くか、線のつなぎ方を変える）`);
      });
    });
    return side;
  }

  // ---------------------------------------------------------------- 大きさと並べ方
  function sizeOf(n, ctx) {
    const nameW = n.label && (isEvent(n) || isGate(n)) ? even(textW(n.label, SIZE.name) + NAME.pad) : 0;
    if (isEvent(n)) return { w: EVENT, h: EVENT, nameW };
    if (isGate(n)) {
      const s = ctx.need({ label: GLYPH[n.kind], size: SIZE.gate, shape: 'diamond', check: false }), k = even(Math.max(s.w, s.h));
      return { w: k, h: k, nameW };
    }
    if (n.kind === 'store') {
      const s = ctx.need({ label: n.label, sub: n.sub, size: SIZE.store, shape: storeShape(n) });
      return { w: even(Math.max(MIN.storeW, s.w + halfExtra(n.label, SIZE.store))), h: even(s.h), nameW };
    }
    const s = ctx.need({ label: n.label, sub: n.sub, size: SIZE.task });
    return { w: even(Math.max(MIN.taskW, s.w + halfExtra(n.label, SIZE.task))), h: even(Math.max(MIN.taskH, s.h)), nameW };
  }
  // 「変わる」の札のある箱の幅: 札（右から 24px）が入り、上の辺の線が札の左を通る（寄せる線は ±min(幅/4, 32)、寄せられない縦の線は真ん中）
  function tagWidth(n, s, routes, d, ctx) {
    const tw = tagW(d.changeTag, ctx), top = routes.filter(r => (r.to === n.id && r.ts === 't') || (r.from === n.id && r.fs === 't'));
    if (!top.length) return Math.max(s.w, even(tw + TAG.right + TAG.margin));
    const still = top.some(r => topShiftOf(r, n, d) === 0);
    const reach = tw + TAG.right + TAG.line;   // 箱の右の端から、線の通る所までの長さ
    return Math.max(s.w, even(still ? 2 * reach : 2 * (reach - SHIFT.max)));
  }
  // 「変わる」の箱の上の辺の線を左へ寄せられるか（縦の線 v は相手の箱の端も同じだけ寄せるので、相手が寄せられる広さの箱のときだけ）。0 なら真ん中
  function topShiftOf(r, n, d) {
    if (r.kind !== 'v') return 1;
    const o = d.byId[r.from === n.id ? r.to : r.from];
    return isBoxy(o) ? 1 : 0;
  }
  const shiftOf = w => Math.min(w / SHIFT.k, SHIFT.max);
  // 線の端の寄せ（{ from, to } px。右が正）。1 つの辺に入る 2 本: 左から来る線は左・右から来る線と戻りの線は右（同じ向きの 2 本は、
  // 近いレーンから来る線を来る側に。遠い線の縦の部分を、近い線の横の部分が横切らない）。「変わる」の箱の上の辺は札を避けて左
  function shiftsOf(d, routes, size) {
    const sh = routes.map(() => ({ from: 0, to: 0 })), groups = new Map();
    routes.forEach((r, i) => { const k = `${r.to}:${r.ts}`; groups.set(k, (groups.get(k) || []).concat([i])); });
    groups.forEach(list => {
      if (list.length < 2) return;
      const B = d.byId[routes[list[0]].to], m = shiftOf(size[B.id].w);
      const dir = r => (isLoop(r) ? 2 : Math.sign(d.byId[r.from].col - B.col));
      const far = r => Math.abs(d.byId[r.from].lane - B.lane);
      const [a, b] = list.slice().sort((x, y) => dir(routes[x]) - dir(routes[y]) || (far(routes[x]) - far(routes[y])) * (dir(routes[x]) < 0 ? 1 : -1));
      sh[a].to = -m;
      sh[b].to = m;
    });
    routes.forEach((r, i) => {
      const A = d.byId[r.from], B = d.byId[r.to];
      if (B.changed && r.ts === 't') sh[i].to = -shiftOf(size[B.id].w) * topShiftOf(r, B, d);
      if (A.changed && r.fs === 't') sh[i].from = -shiftOf(size[A.id].w) * topShiftOf(r, A, d);
      if (r.kind === 'v' && (sh[i].from || sh[i].to)) sh[i].from = sh[i].to = sh[i].from || sh[i].to; // まっすぐの縦の線は両端を同じだけ寄せる
    });
    return sh;
  }
  // 列: 幅は箱と名前の広いほう。列のあいだは矢印の見える長さ以上（札のある横の線は、札〈線の上か下〉が両端の箱〈厚みを含む〉から 8px 離れる分。
  // 隣の列への線はそのあいだで、空いた列を飛ばす線は飛ばす列の幅を足しても足りない分を、通るあいだに分けて足す）。余りは上限まで広げる。
  // 左に見出し（レーンの名前）の列を空ける（区切りの縦線は引かない）
  function columns(d, ctx, size, routes) {
    const A = ctx.area, n = Math.max(...d.nodes.map(x => x.col));
    const colW = Array.from({ length: n }, (_, c) => even(Math.max(MIN.col, ...d.nodes.filter(x => x.col === c + 1).map(x => Math.max(size[x.id].w, size[x.id].nameW)))));
    // 札の真ん中は線の真ん中（線は矢印の分だけ短い）なので、札の左右それぞれに「8px＋厚み」と、矢印の分が要る
    const room = r => labelW(r.label) + 2 * (LABEL.clear + ctx.depth) + LABEL.arrow;
    const span = r => { const a = d.byId[r.from].col, b = d.byId[r.to].col; return { lo: Math.min(a, b), hi: Math.max(a, b) }; };
    const lab = routes.filter(r => r.kind === 'h' && r.label);
    const need = colW.slice(1).map((_, c) => Math.max(GAP_X.min, ...lab.filter(r => span(r).lo === c + 1 && span(r).hi === c + 2).map(room)));
    const far = lab.filter(r => span(r).hi - span(r).lo > 1);
    far.forEach(r => {
      const { lo, hi } = span(r), gaps = need.slice(lo - 1, hi - 1), between = sum(colW.slice(lo, hi - 1));
      const lack = room(r) - (sum(gaps) + between);
      if (lack > 0) for (let g = lo - 1; g < hi - 1; g++) need[g] += Math.ceil(lack / gaps.length);
    });
    const headX = A.x + 2 * LANE.padX + nameIn(d) + d.nameW, head = headX - A.x + LANE.padX;
    const right = ctx.depth + LANE.padX + (d.lanes.some(l => l.data) ? BAND.inset : 0);   // 右の余白（データの帯があれば、帯の右の線の分も）
    const total = head + sum(colW) + sum(need) + right;
    if (total > A.w) {
      const r = far.find(x => { const { lo, hi } = span(x); return sum(need.slice(lo - 1, hi - 1)) > GAP_X.min * (hi - lo); });
      if (r) ctx.fail(`edges の ${r.from} → ${r.to} の札「${r.label}」が箱 ${r.from}・${r.to} に近い（列を飛ばす線の札に、箱のあいだが約 ${room(r)}px 要る。幅が約 ${total}px 要る / area の幅 ${A.w}px。area を広げるか label を短くする）`);
      ctx.fail(`置き場所に入らない（幅。字から見積もって約 ${total}px 要る / area の幅 ${A.w}px）`);
    }
    const each = need.length ? Math.floor((A.w - total) / need.length) : 0;
    const gaps = need.map(g => g + Math.max(0, Math.min(each, GAP_X.max - g)));
    const x = colW.map((_, c) => A.x + head + sum(colW.slice(0, c)) + sum(gaps.slice(0, c)));
    return { x, w: colW, headX, frameW: x[n - 1] + colW[n - 1] + right - A.x };
  }
  // 戻りの線の通り道の高さと、線の場所（通り道の外の端からの長さ）。札の無い線は CHANNEL の真ん中。札のある線は、area に入るなら
  // 札を外側（上側を通る線なら上。元の絵）に置ける高さ（札の外の端が区切りの線から 8px・帯の余白 padY のうち 8px まで使う）にし、
  // 入らなければ 26＋2×8 に詰める（札は外側が区切りの線にかかるので内側〈箱の行の側。札の下に箱の無い所〉へ。placeLabels）。線から箱の行までは同じ
  function channelOf(rs, outer) {
    if (!rs.length) return { h: 0, at: 0 };
    if (!rs.some(r => r.label)) return { h: CHANNEL, at: CHANNEL / 2 };
    const L = sideLabel(), drop = L.off / 2 + LABEL.clear;   // 線から箱の行まで（詰めたときの真ん中と同じ 21px）
    const at = outer ? L.off + L.h + LABEL.clear - LANE.padY : drop;
    return { h: at + drop, at };
  }
  // 帯 1 本の高さ: 区切りからの余白・戻りの線の通り道（上・下）・箱の行（丸とひし形の名前と、「変わる」の札〈上へ 23px〉を含む）
  function laneMetrics(li, d, ctx, size, side, routes, outer) {
    const ns = d.nodes.filter(n => n.lane === li), nm = n => (size[n.id].nameW ? NAME.gap + NAME.h : 0);
    const tag = n => (n.changed ? TAG.up + TAG.clear : 0);
    const top = Math.max(LANE.nameH / 2, ...ns.map(n => size[n.id].h / 2 + (side[n.id] === 't' ? nm(n) : 0) + tag(n)));
    const bot = Math.max(LANE.nameH / 2, ...ns.map(n => size[n.id].h / 2 + ctx.depth + (side[n.id] === 'b' ? nm(n) : 0)));
    const A = channelOf(routes.filter(r => r.kind === 'above' && r.lane === li), outer), B = channelOf(routes.filter(r => r.kind === 'below' && r.lane === li), outer);
    const inset = d.lanes[li].data ? BAND.inset : 0;   // データの帯の下の線は、プールの枠より inset 上にある
    return { top, bot, chA: A.h, chB: B.h, atA: A.at, atB: B.at, inset, h: 2 * LANE.padY + A.h + top + bot + B.h + inset };
  }
  // 帯を上から積む（同じプールの帯は区切りの線をはさんで隣り合い、プールのあいだは空ける）。area に入るなら全部の帯をいちばん高い帯にそろえ、
  // そろえた分は帯の上下に半分ずつ足す（元の絵はレーンの高さが同じ）。push[i]: { t, b } はレーン i の箱の行の上・下に足す長さ（札を区切りの線から離すため）
  // 戻りの線の札を外側に置ける通り道（outer）で入るならそれ、入らなければ詰めた通り道で積む
  function lanesY(d, ctx, size, side, routes, push, why) {
    const A = ctx.area, gaps = d.lanes.slice(1).map((l, i) => (l.pool === d.lanes[i].pool ? 0 : LANE.poolGap));
    const metrics = outer => d.lanes.map((_, li) => laneMetrics(li, d, ctx, size, side, routes, outer));
    const height = m => sum(m.map((x, i) => x.h + push[i].t + push[i].b)) + sum(gaps);
    const roomy = metrics(true), m = height(roomy) <= A.h ? roomy : metrics(false);
    const own = m.map((x, i) => x.h + push[i].t + push[i].b), tall = Math.max(...own);
    const base = d.lanes.length * tall + sum(gaps) <= A.h ? own.map(() => tall) : own;
    const total = sum(base) + sum(gaps);
    if (total > A.h) {
      if (why) ctx.fail(`${why}。離すには高さが約 ${total}px 要る / area の高さ ${A.h}px（area を高くするか、col を変えて線を折るか、label を省く）`);
      ctx.fail(`置き場所に入らない（高さ。レーン ${d.lanes.length} 本に約 ${total}px 要る / area の高さ ${A.h}px）`);
    }
    const extra = Math.floor(Math.min(LANE.extraMax, (A.h - total) / d.lanes.length) / 2) * 2;
    let y = A.y;
    return m.map((x, i) => {
      const h = base[i] + extra, pad = (extra + base[i] - own[i]) / 2;
      const top = y + LANE.padY + pad + push[i].t, bottom = y + h - LANE.padY - pad - push[i].b - x.inset;
      const out = { y, h, cy: top + x.chA + x.top, chA: top + x.atA, chB: bottom - x.atB };
      y += h + (gaps[i] || 0);
      return out;
    });
  }

  // ---------------------------------------------------------------- 箱と線を作る
  function boxOf(n, s, cx, cy, d) {
    const base = { id: n.id, kind: 'box', x: cx - s.w / 2, y: cy - s.h / 2, w: s.w, h: s.h };
    const tag = n.changed ? { tag: d.changeTag, tagPos: 'right', tagTone: 'lime' } : {};
    if (isEvent(n)) return { ...base, shape: 'circle', ...(n.kind === 'end' ? { thick: true } : {}) };
    if (isGate(n)) return { ...base, shape: 'diamond', label: GLYPH[n.kind], size: SIZE.gate };
    if (n.kind === 'store') return { ...base, shape: storeShape(n), label: n.label, sub: n.sub, size: SIZE.store, ...tag };
    return { ...base, label: n.label, sub: n.sub, size: SIZE.task, ...tag };
  }
  // 見えない点（区切りの線の端。1px 四方で、枠の内側に置く）と、その間の線（細い灰。状態で色を変えず、trace でも光らない）
  const dot = (id, x, y) => ({ id, kind: 'text', x, y, w: 1, h: 1 });
  const rule = (id, from, to, fs, ts) => ({ id, from, to, fromSide: fs, toSide: ts, arrow: 'none', fromGap: 0, toGap: 0, tone: 'gray', weight: 'thin' });
  // プールごとに: 枠（灰）・レーンの区切り（横の線）・レーンの名前。データの帯（灰の薄い塗り）はプールの枠のあとに置く（枠の白い塗りに隠れない）
  function poolParts(d, ctx, C, L) {
    const A = ctx.area, pools = [], nodes = [], edges = [], bands = [];
    d.lanes.forEach((l, i) => { if (i === 0 || l.pool !== d.lanes[i - 1].pool) pools.push([]); pools[pools.length - 1].push(i); });
    pools.forEach((ls, k) => {
      const p = `pool.${k + 1}`, y0 = L[ls[0]].y, y1 = L[ls[ls.length - 1]].y + L[ls[ls.length - 1]].h;
      nodes.push({ id: p, kind: 'frame', x: A.x, y: y0, w: C.frameW, h: y1 - y0, tone: 'gray' });
      ls.slice(0, -1).forEach(i => {
        const y = L[i].y + L[i].h;
        nodes.push(dot(`div.${i + 1}.l`, A.x, y), dot(`div.${i + 1}.r`, A.x + C.frameW - 1, y));
        edges.push(rule(`div.${i + 1}`, `div.${i + 1}.l`, `div.${i + 1}.r`, 'r', 'l'));
      });
    });
    d.lanes.forEach((l, i) => {
      if (l.data) bands.push({ id: `band.${i + 1}`, kind: 'frame', x: A.x + BAND.inset, y: L[i].y, w: C.frameW - 2 * BAND.inset, h: L[i].h - BAND.inset, fill: 'grayTint', tone: 'gray' });
    });
    d.lanes.forEach((l, i) => nodes.push({ id: `lane.${i + 1}`, kind: 'text', x: A.x + LANE.padX + nameIn(d), y: L[i].y + L[i].h / 2 - LANE.nameH / 2,
      w: d.nameW, h: LANE.nameH, label: l.label, size: SIZE.lane, weight: 800, align: 'left' }));
    return { nodes: nodes.concat(bands), edges };
  }
  function nodeParts(d, ctx, size, side, C, L) {
    return d.nodes.flatMap(n => {
      const s = size[n.id], cx = C.x[n.col - 1] + C.w[n.col - 1] / 2, cy = L[n.lane].cy, box = boxOf(n, s, cx, cy, d);
      if (!s.nameW) return [box];
      const y = side[n.id] === 't' ? box.y - NAME.gap - NAME.h : box.y + box.h + ctx.depth + NAME.gap;
      return [box, { id: `${n.id}.name`, kind: 'text', x: cx - s.nameW / 2, y, w: s.nameW, h: NAME.h, label: n.label, size: SIZE.name, weight: 600, align: 'center' }];
    });
  }
  // 線（札の置き場所 labelPos・labelSeg は placeLabels で決める）。端を寄せる線は、折れ点（via）も同じだけ寄せて直角を保つ
  function edgeOf(r, d, C, L, sh) {
    const A = d.byId[r.from], B = d.byId[r.to], cx = n => C.x[n.col - 1] + C.w[n.col - 1] / 2;
    const e = { id: `${r.from}-${r.to}`, from: r.from, to: r.to, fromSide: r.fs, toSide: r.ts, ...(r.label ? { label: r.label } : {}),
      ...(r.message || r.data ? { dotted: true } : {}), ...(sh.from ? { fromShift: sh.from } : {}), ...(sh.to ? { toShift: sh.to } : {}) };
    if (r.kind === 'vh') return { ...e, via: [[cx(A) + sh.from, L[B.lane].cy]] };
    if (r.kind === 'hv') return { ...e, via: [[cx(B) + sh.to, L[A.lane].cy]] };
    if (isLoop(r)) {
      const y = r.kind === 'above' ? L[A.lane].chA : L[A.lane].chB;
      return { ...e, via: [[cx(A) + sh.from, y], [cx(B) + sh.to, y]] };
    }
    return e;
  }

  // ---------------------------------------------------------------- 線の横の札の置き場所
  // 候補（区間の番号 seg と側 pos）。横の線は上→下、縦の線は右→左、折れ線は横の部分（札より短ければ使わない）→ 縦の部分、
  // 戻りの線は横の部分の外側（上側を通る線は上）→ 内側
  function labelCands(r, geo, w) {
    const pts = geo.pts, len = k => Math.hypot(pts[k + 1].x - pts[k].x, pts[k + 1].y - pts[k].y);
    const hor = k => (len(k) >= w + 2 * LABEL.clear ? [{ seg: k, pos: 'above' }, { seg: k, pos: 'below' }] : []);
    const ver = k => [{ seg: k, pos: 'right' }, { seg: k, pos: 'left' }];
    if (r.kind === 'h') return [{ pos: 'above' }, { pos: 'below' }];
    if (r.kind === 'v') return [{ pos: 'right' }, { pos: 'left' }];
    if (isLoop(r)) return [{ seg: 1, pos: r.kind }, { seg: 1, pos: r.kind === 'above' ? 'below' : 'above' }];
    return r.kind === 'hv' ? hor(0).concat(ver(1)) : hor(1).concat(ver(0));
  }
  // 札の障害物: 箱（厚みを含む）と字・「変わる」の札・区切りの線とプールの枠の辺（横の線 rules・縦の線 walls）・ほかの線
  function obstaclesOf(d, ctx, nodes, edges, by) {
    const lib = global.EP.lib, out = { boxes: [], rules: [], walls: [], lines: [] };
    nodes.forEach(n => {
      if (n.kind === 'frame') {
        out.rules.push({ y: n.y, x0: n.x, x1: n.x + n.w, what: 'プールの枠' }, { y: n.y + n.h, x0: n.x, x1: n.x + n.w, what: 'プールの枠' });
        out.walls.push({ x: n.x, y0: n.y, y1: n.y + n.h }, { x: n.x + n.w, y0: n.y, y1: n.y + n.h });
        return;
      }
      if (n.kind === 'text' && !n.label) return;
      const dp = n.kind === 'text' ? 0 : Math.min(ctx.depth, Math.min(n.w, n.h) * 0.15);
      out.boxes.push({ id: n.id, x: n.x, y: n.y, w: n.w + dp, h: n.h + dp });
      if (n.tag) { const tw = tagW(n.tag, ctx); out.boxes.push({ id: `${n.id} の札`, x: n.x + n.w - TAG.right - tw, y: n.y - TAG.up, w: tw, h: 2 * TAG.up }); }
    });
    edges.forEach(e => {
      const pts = lib.edgeGeometry(e, by).pts;
      if (e.tone === 'gray' && e.weight === 'thin') out.rules.push({ y: pts[0].y, x0: Math.min(pts[0].x, pts[1].x), x1: Math.max(pts[0].x, pts[1].x), what: `区切りの線（${e.id}）` });
      else out.lines.push({ id: e.id, pts });
    });
    return out;
  }
  const gapOf = (a, b) => {
    const dx = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w)), dy = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));
    return dx >= 0 && dy >= 0 ? Math.hypot(dx, dy) : Math.max(dx, dy);
  };
  function crossesRect(pts, r) {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], k = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 4));
      for (let j = 0; j <= k; j++) {
        const x = a.x + (b.x - a.x) * j / k, y = a.y + (b.y - a.y) * j / k;
        if (x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) return true;
      }
    }
    return false;
  }
  // 札の四角 r が何にかかるか（null なら置ける）。区切りの線・枠の上下の辺にかかるときは { rule: y } を返す（レーンを広げて離せる）
  function labelHit(r, id, ob, placed) {
    const c = LABEL.clear, grow = { x: r.x - c, y: r.y - c, w: r.w + 2 * c, h: r.h + 2 * c };
    // 区切りの線を先に見る（プールの枠と区切りの線が同じ高さのとき〈データの帯の上〉、区切りの線の名前で知らせる）
    const rule = ob.rules.slice().reverse().find(q => q.x1 > r.x && q.x0 < r.x + r.w && q.y > grow.y && q.y < grow.y + grow.h);
    if (rule) return { rule: rule.y, what: rule.what };
    if (ob.walls.some(q => q.x > grow.x && q.x < grow.x + grow.w && q.y1 > r.y && q.y0 < r.y + r.h)) return { what: 'プールの枠' };
    const box = ob.boxes.find(b => gapOf(r, b) < c - 0.5);
    if (box) return { what: `箱 ${box.id}` };
    if (placed.some(p => gapOf(r, p) < c - 0.5)) return { what: 'ほかの札' };
    const inner = { x: r.x + 2, y: r.y + 2, w: r.w - 4, h: r.h - 4 };
    const line = ob.lines.find(l => l.id !== id && crossesRect(l.pts, inner));
    return line ? { what: `線 ${line.id}` } : null;
  }
  // 札のある線ごとに、候補を前から試して置ける所に決める。どの候補も置けなければ、最初の候補が区切りの線にかかるならレーンを広げる量
  // （hit: { lane, at: 't'|'b', by, why }）を返し、ほかのものにかかるならエラー
  function placeLabels(d, ctx, L, nodes, rules, edges, routes) {
    const lib = global.EP.lib, by = Object.fromEntries(nodes.map(n => [n.id, n])), ob = obstaclesOf(d, ctx, nodes, rules.concat(edges), by);
    const placed = [], out = edges.slice(), size = { h: sideLabel().h };
    for (let i = 0; i < routes.length; i++) {
      const r = routes[i], e = edges[i];
      if (!r.label) continue;
      const geo = lib.edgeGeometry(e, by), w = labelW(r.label), cands = labelCands(r, geo, w);
      const at = c => ({ ...e, labelPos: c.pos, ...(c.seg != null ? { labelSeg: c.seg } : {}) });
      const rect = c => lib.labelBox(geo, at(c), { w, h: size.h });
      const ok = cands.find(c => !labelHit(rect(c), e.id, ob, placed));
      if (ok) { placed.push(rect(ok)); out[i] = at(ok); continue; }
      return { hit: widen(r, cands[0], rect(cands[0]), labelHit(rect(cands[0]), e.id, ob, placed), d, L, ctx) };
    }
    return { edges: out };
  }
  // 札が区切りの線（y）にかかるときに広げるレーンと量。横の部分の札: そのレーンの行の上（札が上）か下（札が下）を空ける。
  // 縦の部分の札（レーンをまたぐ）: 区切りの下のレーンの行を下げる（行を p 下げると、縦の線の真ん中の札は p/2 下がる）
  function widen(r, c, rect, hit, d, L, ctx) {
    const why = `edges の ${r.from} → ${r.to} の札「${r.label}」が${hit.what}にかかる`;
    if (hit.rule == null) ctx.fail(`${why}（札を置く場所が無い。col を変えて線を離すか、label を短くするか省く）`);
    const vertical = c.pos === 'left' || c.pos === 'right', c8 = LABEL.clear;
    if (vertical) {
      // 区切りの線の下のレーン（プールのあいだでは、下のプールの最初のレーン）
      const lane = L.findIndex((x, i) => Math.abs(x.y - hit.rule) < 1 || (i > 0 && Math.abs(L[i - 1].y + L[i - 1].h - hit.rule) < 1));
      if (lane <= 0) ctx.fail(`${why}（レーンを下げても離せない。col を変えて線を折るか、label を省く）`);
      return { lane, at: 't', by: even(2 * (hit.rule + c8 - rect.y) + 2), why };
    }
    const lane = d.byId[r.kind === 'vh' ? r.to : r.from].lane;
    if (c.pos === 'above') return { lane, at: 't', by: even(hit.rule + c8 - rect.y + 2), why };
    return { lane, at: 'b', by: even(rect.y + rect.h + c8 - hit.rule + 2), why };
  }
  function layout(fig, ctx) {
    const d = read(fig, ctx);
    d.nameW = even(Math.max(...d.lanes.map(l => textW(l.label, SIZE.lane))) + 8);
    const { routes, used } = routeAll(d, ctx);
    const side = nameSides(d, used, ctx);
    const size = Object.fromEntries(d.nodes.map(n => [n.id, sizeOf(n, ctx)]));
    d.nodes.filter(n => n.changed).forEach(n => { size[n.id] = { ...size[n.id], w: tagWidth(n, size[n.id], routes, d, ctx) }; });
    const C = columns(d, ctx, size, routes), sh = shiftsOf(d, routes, size), push = d.lanes.map(() => ({ t: 0, b: 0 }));
    let why = null;
    for (let k = 0; k <= MAX.push; k++) {
      const L = lanesY(d, ctx, size, side, routes, push, why), P = poolParts(d, ctx, C, L);
      const nodes = P.nodes.concat(nodeParts(d, ctx, size, side, C, L)), edges = routes.map((r, i) => edgeOf(r, d, C, L, sh[i]));
      const res = placeLabels(d, ctx, L, nodes, P.edges, edges, routes);
      if (!res.hit) return { nodes, edges: P.edges.concat(res.edges) };
      push[res.hit.lane][res.hit.at] += res.hit.by;
      why = res.hit.why;
    }
    return ctx.fail(`${why}（レーンを広げても離せない。col を変えて線を折るか、label を省く）`);
  }

  // ---------------------------------------------------------------- 決まった動き
  const has = (parts, id) => parts.nodes.some(n => n.id === id);
  // プールの枠 → 区切りの線（灰）が伸びて、レーンの名前が上から出る（データの帯は最後のレーンの名前と一緒に）→ 列の順（同じ列は上から）に、
  // 入る線が伸びて箱が出る。戻りの線は、戻る元の箱が出たあとに伸びる → 最後に「変わる」の箱に列の順に波紋（どこが変わるかを最後に見せる）
  function poolBeats(d, parts) {
    const beats = [];
    parts.nodes.filter(n => /^pool\.\d+$/.test(n.id)).forEach(p => beats.push({ items: [{ do: 'pop', on: p.id }], gap: BEAT.pool }));
    // データの帯は名前と同じ拍で先に出し（行き過ぎない ease out。枠からはみ出さない）、名前は帯が出きってから出す（出る途中の帯に名前が重ならない）
    d.lanes.forEach((_, i) => {
      const band = has(parts, `band.${i + 1}`), at = band ? BAND.pop : 0;
      beats.push({
        items: (band ? [{ do: 'pop', on: `band.${i + 1}`, dur: BAND.pop, ease: 'out' }] : []).concat([{ do: 'pop', on: `lane.${i + 1}`, at, ...(band ? { ease: 'out' } : {}) }],
          has(parts, `div.${i + 1}.l`) ? [{ do: 'grow', on: `div.${i + 1}`, at: 0.1, dur: 0.5 }] : []), gap: BEAT.lane + at,
      });
    });
    return beats;
  }
  function reveal(fig, parts, opt, ctx) {
    const d = read(fig, ctx), beats = poolBeats(d, parts);
    const order = d.nodes.slice().sort((a, b) => a.col - b.col || a.lane - b.lane), shown = new Set();
    order.forEach(n => {
      const ins = parts.edges.filter(e => e.to === n.id && shown.has(e.from)), backs = parts.edges.filter(e => e.from === n.id && shown.has(e.to));
      const at = ins.length ? 0.35 : 0;
      beats.push({
        items: ins.map(e => ({ do: 'grow', on: e.id, dur: 0.5 })).concat([{ do: 'pop', on: n.id, at }],
          has(parts, `${n.id}.name`) ? [{ do: 'pop', on: `${n.id}.name`, at }] : [], backs.map(e => ({ do: 'grow', on: e.id, at: at + 0.55, dur: 0.6 }))),
        gap: backs.length ? BEAT.back : BEAT.node,
      });
      shown.add(n.id);
    });
    const changed = order.filter(n => n.changed && has(parts, n.id));
    if (changed.length) beats.push({ items: changed.map((n, k) => ({ do: 'ripple', on: n.id, at: k * BEAT.ripple })), gap: BEAT.node });
    return beats;
  }
  // 印の進み方（拍ごとの「通る線」と「着く箱」）。排他は 1 本、ほかは全部へ。並行の合流は全部そろってから。前に通った箱・to・行き止まりで止まる
  function walk(g, from, opt) {
    const waves = [], stops = new Set(), seen = new Set([from]), wait = Object.create(null);
    let tokens = [from];
    for (let k = 0; k < g.limit && tokens.length; k++) {
      const moves = [];
      tokens.forEach(n => {
        const outs = g.outs[n] || [];
        if ((n === opt.to && k > 0) || !outs.length) { stops.add(n); return; }
        moves.push(...(g.kind[n] === 'decision' ? [outs.find(o => o.to === opt.choose[n]) || outs[0]] : outs));
      });
      if (!moves.length) break;
      const next = [];
      moves.forEach(m => {
        if (g.join(m.to) && (wait[m.to] = (wait[m.to] || 0) + 1) < g.ins[m.to]) return;
        if (seen.has(m.to)) { stops.add(m.to); return; }
        seen.add(m.to);
        next.push(m.to);
      });
      waves.push({ moves, arrive: Array.from(new Set(moves.map(m => m.to))) });
      tokens = next;
    }
    Object.keys(wait).forEach(j => { if (wait[j] < g.ins[j]) stops.add(j); });
    return { waves, stops };
  }
  // 印の通る線: 同じプールの順番の流れだけ（データの保管所との点線〈データの関連付け〉・別のプールへの点線は通らない）
  function graphOf(d) {
    const kind = Object.fromEntries(d.nodes.map(n => [n.id, n.kind])), outs = Object.create(null), ins = Object.create(null);
    d.edges.filter(e => !e.message && !e.data).forEach(e => {
      (outs[e.from] = outs[e.from] || []).push({ edge: `${e.from}-${e.to}`, to: e.to, label: !!e.label });
      ins[e.to] = (ins[e.to] || 0) + 1;
    });
    return { kind, outs, ins, limit: d.nodes.length * 2 + 2, join: id => kind[id] === 'parallel' && ins[id] > 1 };
  }
  function traceOpt(opt, d, g, ctx) {
    const name = (k, v) => { const id = ctx.local(String(v)); if (!d.byId[id]) ctx.fail(`trace の ${k}「${v}」は箱の名前（${d.nodes.map(n => `${ctx.id}.${n.id}`).join('・')}）`); return id; };
    const from = opt.from != null ? name('from', opt.from) : (d.nodes.find(n => n.kind === 'start') || d.nodes[0]).id;
    const to = opt.to != null ? name('to', opt.to) : null, choose = Object.create(null);
    if (opt.choose != null && (typeof opt.choose !== 'object' || Array.isArray(opt.choose))) ctx.fail('trace の choose は { ひし形の名前: 次の箱の名前 }');
    Object.entries(opt.choose || {}).forEach(([k, v]) => {
      const a = name('choose', k), b = name('choose', v);
      if (d.byId[a].kind !== 'decision') ctx.fail(`trace の choose の「${k}」はひし形（排他のゲートウェイ）ではない`);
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
  // 開始の丸から: 印が線を進み、着いた箱で波紋。通った箱は done、止まった所は active（1 つの名前の状態は最後に着いたときに 1 回だけ切り替える）
  function trace(fig, parts, opt, ctx) {
    const tok = token(opt, ctx), d = read(fig, ctx), g = graphOf(d), o = traceOpt(opt, d, g, ctx);
    const { waves, stops } = walk(g, o.from, o);
    const last = Object.create(null), lastE = Object.create(null);
    waves.forEach((w, k) => { w.moves.forEach(m => { lastE[m.edge] = k; }); w.arrive.forEach(n => { last[n] = k; }); });
    const stateOf = n => (stops.has(n) ? 'active' : isGate(d.byId[n]) ? null : 'done');
    const setAt = (id, k, at) => (last[id] === k && stateOf(id) ? [{ do: 'set', on: id, to: stateOf(id), at }] : []);
    ctx.fitPacket(parts, Object.keys(lastE), tok, { ease: 'out' });
    const first = { items: [{ do: 'ripple', on: o.from }].concat(last[o.from] == null && stateOf(o.from) ? [{ do: 'set', on: o.from, to: stateOf(o.from), at: 0.4 }] : []), gap: BEAT.start };
    // 通った線は全部、印が進み、線は印と一緒に光って伸びる（active のまま残る。札のある線では、印は札の所で消える〈engine〉）
    const run = (m, k) => [{ do: 'packet', on: m.edge, dur: BEAT.run, ease: 'out', ...tok }]
      .concat(lastE[m.edge] === k ? [{ do: 'grow', on: m.edge, dur: BEAT.run, ease: 'out' }, { do: 'set', on: m.edge, to: 'active' }] : []);
    return [first].concat(waves.map((w, k) => ({
      items: w.moves.flatMap(m => run(m, k)).concat(w.arrive.flatMap(n => [{ do: 'ripple', on: n, at: BEAT.run }].concat(setAt(n, k, BEAT.run + 0.2)))),
      gap: BEAT.wave,
    })));
  }

  global.EP.figures.register('swimlane', { keys: ['lanes', 'dataLane', 'changeTag', 'storeShape', 'nodes', 'edges'], traceKeys: ['from', 'to', 'choose', 'text', 'icon'], layout, reveal, trace });
})(typeof window !== 'undefined' ? window : globalThis);
