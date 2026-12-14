/* 解説動画エンジンの箱のノード（engine/nodes.js）。box・person・ai・card・note・doc・file・bubble・panel・frame・text・icon・logo の
 * 組み立て（buildNode）と、状態の見た目の当て方（applyNode・applyLine）、疑似 3D の厚み、type の字の分け方、count の数の入れ物。
 * box の shape（circle 丸・diamond ひし形・cylinder 円柱・flag 旗・open 左右が開いた長方形〈DFD の保管所。head で仕切りの左の字〉）と
 * thick（太い輪郭）・solid（線の色で塗りつぶす。厚みなし）もここで描く（形の計算は lib.js）。
 * 第 2 回の部品（書いたときだけ効く）: fill 塗り・tone 輪郭と字の色・ring 丸の輪・kind table 表・font mono 等幅・aside 右の字・tagTone 枠の札の色・
 * radius 角の丸み・stack 束。色と太さは paintOf が状態の見た目（LOOK）と箱の項目から決める（DOM を使わないのでテストが直に見る）。
 * 色は名前（ink・gray・accent・white・done・onAccent…）で持ち、lib.js がテーマの RGB に直す。build.mjs が motion.js の次に読み込む。
 */
(function (global) {
  'use strict';
  const LIB = global.EP.lib;
  const { ICONS, GLYPH, THEME, TAIL, clamp, rgbStr, rgbaStr, mixColor, accentOf, svgIcon, esc, rich, el, svgEl, place, cylRy } = LIB;
  const HANG = 1.1;     // ✓ を label の左にぶら下げる幅（em）。✓ は 0.8em、字との間は 0.3em（engine.css の .lb .chk と同じ）
  const HANG_GAP = 10;  // ぶら下げた ✓ と、その左のアイコン（か枠）とのすき間 px
  const TONES = ['dark', 'lime', 'light'];
  // 行の頭の札だけに書ける none は見えない札（場所だけ取る）。札の無い行を札のある行と同じ高さ・同じ字の頭にそろえる（erd の PK・FK の無い列）
  const LINE_TONES = TONES.concat('none');
  const CONTAINERS = ['panel', 'frame'];
  const FRAMELESS = ['text', 'icon', 'logo'];
  const FLAT = ['frame'];  // 疑似 3D の厚みを付けない枠
  const DEPTH_LAYERS = 6;  // 厚みの面を何枚重ねて描くか
  const DEPTH_RATIO = 0.15; // 小さい箱（地図の点など）は厚みを短辺のこの割合までにする（重く見えないように）
  // 箱の内側の余白 [上下, 左右] px（engine.css の .nd .body の padding と同じ値）。row は左右 28、doc・panel は左上から詰める
  const PAD = { box: [16, 24], row: [16, 28], doc: [24, 30] };
  const CHECK_MARGIN = 16; // 真ん中にそろえた label にぶら下げる ✓ と、左の枠のあいだ（engine.js の MARGIN.padX と同じ）
  const THICK = 4;         // thick: true の輪郭を、状態の線の太さより何 px 太くするか（BPMN の終了のイベント）
  // 形の中の字を置ける四角は、外の四角のこの割合（lib.js の innerRect と同じ。円柱は高さからふたと底の分を引く）
  const SHAPE_FIT = { circle: Math.SQRT2, diamond: 2 };

  // ---------------------------------------------------------------- 見た目の表（状態 → 数値）
  // tgF・tgT・tgL は枠の札と番号の丸の塗り・字・縁。idl は「idle らしさ」（行の頭の札の色に使う）。mkOn は label の mark を出すか。
  // depth は疑似 3D の厚みの割合（テーマで on のとき。idle・next は平らな点線の枠、active・done・problem は立体の積み木）
  const TAG_ON = { tgF: 'ink', tgT: 'white', tgL: 'ink', idl: 0, mkOn: 1 };
  const DONE = { fill: 'white', stroke: 'done', sw: 3, dash: 0, fg: 'ink', ac: 'accent', glow: 0, hatch: 0, x: 0, check: 1, under: 0, mk: 0, depth: 1, ...TAG_ON };
  const LOOK = {
    idle: { fill: 'white', stroke: 'gray', sw: 3, dash: 1, fg: 'gray', ac: 'gray', glow: 0, hatch: 0, x: 0, check: 0, under: 0, mk: 0, depth: 0,
      tgF: 'white', tgT: 'gray', tgL: 'gray', idl: 1, mkOn: 0 },
    next: { fill: 'white', stroke: 'ink', sw: 3, dash: 1, fg: 'ink', ac: 'accent', glow: 0, hatch: 0, x: 0, check: 0, under: 0, mk: 0, depth: 0, ...TAG_ON },
    active: { fill: 'accent', stroke: 'ink', sw: 5, dash: 0, fg: 'onAccent', ac: 'white', glow: 1, hatch: 0, x: 0, check: 0, under: 0, mk: 1, depth: 1, ...TAG_ON },
    done: DONE,
    back: { ...DONE, stroke: 'ink', check: 0 }, // active のものを dim に引くときの見た目（done の塗りと線。✓ は付けない）
    problem: { fill: 'white', stroke: 'ink', sw: 3, dash: 0, fg: 'ink', ac: 'gray', glow: 0, hatch: 1, x: 1, check: 0, under: 0, mk: 0, depth: 1, ...TAG_ON },
    plain: { fill: 'white', stroke: 'ink', sw: 3, dash: 0, fg: 'ink', ac: 'accent', glow: 0, hatch: 0, x: 0, check: 0, under: 0, mk: 0, depth: 1, ...TAG_ON },
  };
  const CONTAINER_ACTIVE = { ...LOOK.active, fill: 'white', stroke: 'accent', sw: 8, fg: 'ink', ac: 'accent', glow: 0, under: 1, mk: 0 };
  const LINE_LOOK = {
    base: { fg: 'inherit', idl: 'inherit', mk: 0, hatch: 0, x: 0, check: 0 },
    idle: { fg: 'gray', idl: 1, mk: 0, hatch: 0, x: 0, check: 0 },
    next: { fg: 'ink', idl: 0, mk: 0, hatch: 0, x: 0, check: 0 },
    plain: { fg: 'ink', idl: 0, mk: 0, hatch: 0, x: 0, check: 0 },
    active: { fg: 'ink', idl: 0, mk: 1, hatch: 0, x: 0, check: 0 },
    done: { fg: 'ink', idl: 0, mk: 0, hatch: 0, x: 0, check: 1 },
    problem: { fg: 'ink', idl: 0, mk: 0, hatch: 1, x: 1, check: 0 },
  };
  // 行の頭の札の色（塗り・字・縁）。親か行が idle のあいだは LINE_TAG_IDLE に寄せる
  const LINE_TAG = { lime: ['accent', 'onAccent', 'ink'], dark: ['ink', 'white', 'ink'], light: ['white', 'ink', 'ink'] };
  const LINE_TAG_IDLE = ['white', 'gray', 'gray'];

  // ---------------------------------------------------------------- 第 2 回の箱の部品（B1〜B11。どれも書いたときだけ効く）
  // 図の型が元の tech の表し方（Git の段の色の点・ER 図の表・旗の札など）を描くために足した。書かない箱は今と同じ見た目になる。
  // 色はテーマの役の名前と、それを白に寄せた tint だけで書く（dark・podcast のテーマでも、その色に置き換わる）
  // B1 fill・B3 ring に書ける色（muted は Git のツリーの main の段の点。テーマの gray は水色と明るさが同じで見分けにくい）
  const FILLS = ['white', 'ink', 'gray', 'accent', 'warn', 'accentTint', 'grayTint', 'muted', 'warnTint', 'accentDeep']; // accentDeep はファネル・ピラミッドの濃い段
  // 第 3 回 半透明の円（translucent: true。ベン図の円）の塗りの不透明度。重なってよいので、重なりの検査から外す（inspect.js の free）
  const TRANSLUCENT = { alpha: 0.42, idle: 0.16, active: 0.58 };
  const BOX_TONES = ['warn', 'gray', 'muted'];                                         // B2 tone
  const INK_SIDE = 0.4;     // ink の塗りの厚みの面は ink を白にこの割合寄せる（tech の shade は ink なので、混ぜると表と同じ色になる）
  const GRAY_FRAME_W = 2;   // tone: 'gray' の frame の枠の太さ（スイムレーンの枠。流れの線より弱く見せる）
  const RING_IN = 14;       // ring の白い中心の、外の四角からの深さ（縁の線の中心 2.5＋線の半分 1.5＋輪 10px）
  const FLAG_TIP = 0.35;    // 旗のとがりの深さ（高さに対する割合）
  const FLAG_R = 8;         // 旗の左の角の丸み
  // 表: 帯の上下の余白・字の左の余白（帯と行で同じ）・行の入れ物の上下左右の余白・行のあいだ（区切りの線はこの真ん中）・
  // 帯のアイコンと名前のあいだ・行の上下と左右の余白と札と字のあいだ（engine.css の .ln と同じ）・区切りの線の左右の空き
  const TABLE = { bandPadY: 12, padX: 20, lnsTop: 10, lnsBottom: 12, lnsX: 8, rowGap: 12, iconGap: 12, rowPadY: 5, rowPadX: 12, rowGapX: 10, sepX: 12 };
  const LINE_SPACE = { rowPadY: 5, rowPadX: 12, rowGapX: 10, rowGap: 6 }; // 表のほかの箱の行（engine.css の .ln と .lns）
  const STACK = { step: 14, count: 2 }; // 束: 後ろの箱を右下へ step px ずつ count 枚
  const BACK_SW = 3;        // 束の後ろの箱の輪郭の太さ（active でも太くしない。強調するのは手前の箱だけ）
  const ASIDE = { size: 24, pad: 12, gap: 22 }; // 右の字の大きさ・行の左右の余白（engine.css の .ln と同じ）・左の字とのすき間
  const paintColor = LIB.tintColor; // 白に寄せた色（accentTint・grayTint・muted）は lib.js の TINTS（線の色と同じ表）
  // 塗りの上の字の色（ink の塗りは白、accent の塗りは強調の上の字の色、ほかは ink）
  const textOn = fill => (fill === 'ink' || fill === 'accentDeep' ? 'white' : fill === 'accent' ? 'onAccent' : 'ink'); // 濃い面の上は白い字
  // 状態で変えない塗り（表は白で固定。帯だけが状態で変わる）。ring は丸の面をその色にする
  const ownFill = n => (n.kind === 'table' ? 'white' : n.ring || n.fill || null);

  // ---------------------------------------------------------------- 形
  function arcRect(x0, y0, x1, y1, r) {
    return `M${x0 + r} ${y0}H${x1 - r}A${r} ${r} 0 0 1 ${x1} ${y0 + r}V${y1 - r}A${r} ${r} 0 0 1 ${x1 - r} ${y1}H${x0 + r}` +
      `A${r} ${r} 0 0 1 ${x0} ${y1 - r}V${y0 + r}A${r} ${r} 0 0 1 ${x0 + r} ${y0}Z`;
  }
  function bubblePath(x0, y0, x1, y1, r, tail) {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, b = 13, o = TAIL;
    return `M${x0 + r} ${y0}${tail === 'top' ? `H${cx - b}L${cx} ${y0 - o}L${cx + b} ${y0}` : ''}H${x1 - r}A${r} ${r} 0 0 1 ${x1} ${y0 + r}` +
      `${tail === 'right' ? `V${cy - b}L${x1 + o} ${cy + 6}L${x1} ${cy + b}` : ''}V${y1 - r}A${r} ${r} 0 0 1 ${x1 - r} ${y1}` +
      `${tail === 'bottom' ? `H${cx + b}L${cx} ${y1 + o}L${cx - b} ${y1}` : ''}H${x0 + r}A${r} ${r} 0 0 1 ${x0} ${y1 - r}` +
      `${tail === 'left' ? `V${cy + b}L${x0 - o} ${cy + 6}L${x0} ${cy - b}` : ''}V${y0 + r}A${r} ${r} 0 0 1 ${x0 + r} ${y0}Z`;
  }
  // 丸は w×h に内接する楕円、ひし形は辺の真ん中を結ぶ四角、円柱は上下が楕円の筒（rim はふたの手前の縁。塗らずに線だけ描く）、
  // 旗は右端がとがった五角形（左の角だけ少し丸める）
  // 角を r だけ丸めた多角形（台形の角）。とがった角のままだと、影（drop-shadow）の描き方がコマごとに 1〜2/255 揺れる（same-frame で実測）
  const TRAP_R = 8;
  function roundPoly(pts, r) {
    const n = pts.length, f = v => +v.toFixed(2);
    const toward = (a, b, d) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.min(d, L / 2) / L; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; };
    let d = '';
    pts.forEach((p, i) => {
      const a = toward(p, pts[(i + n - 1) % n], r), b = toward(p, pts[(i + 1) % n], r);
      d += `${i ? 'L' : 'M'}${f(a[0])} ${f(a[1])}Q${f(p[0])} ${f(p[1])} ${f(b[0])} ${f(b[1])}`;
    });
    return `${d}Z`;
  }
  function shapePath(shape, x0, y0, x1, y1, ry) {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, a = (x1 - x0) / 2, b = (y1 - y0) / 2;
    if (shape === 'circle') return { d: `M${x0} ${cy}A${a} ${b} 0 1 1 ${x1} ${cy}A${a} ${b} 0 1 1 ${x0} ${cy}Z` };
    if (shape === 'diamond') return { d: `M${cx} ${y0}L${x1} ${cy}L${cx} ${y1}L${x0} ${cy}Z` };
    if (shape === 'flag') {
      const sx = +(x1 - (y1 - y0) * FLAG_TIP).toFixed(2), r = FLAG_R;
      return { d: `M${x0 + r} ${y0}H${sx}L${x1} ${cy}L${sx} ${y1}H${x0 + r}A${r} ${r} 0 0 1 ${x0} ${y1 - r}V${y0 + r}A${r} ${r} 0 0 1 ${x0 + r} ${y0}Z` };
    }
    // 台形（ファネル・ピラミッドの段）: 狭い辺を斜めのずれの分だけ内へ（ずれは lib の trapSlant。2.5px 内の線でも斜めの辺は外形の台形と重なる）
    if (LIB.isTrap(shape)) {
      const s = +(x0 + LIB.trapSlant(y1 - y0)).toFixed(2), e = +(x1 - LIB.trapSlant(y1 - y0)).toFixed(2);
      return { d: roundPoly(shape === 'trapezoid' ? [[s, y0], [e, y0], [x1, y1], [x0, y1]] : [[x0, y0], [x1, y0], [e, y1], [s, y1]], TRAP_R) };
    }
    const r = ry;
    return { d: `M${x0} ${y0 + r}A${a} ${r} 0 0 1 ${x1} ${y0 + r}V${y1 - r}A${a} ${r} 0 0 1 ${x0} ${y1 - r}Z`, rim: `M${x0} ${y0 + r}A${a} ${r} 0 0 0 ${x1} ${y0 + r}` };
  }
  // 左右が開いた長方形（DFD の保管所）: 面（d）は四角で塗るだけ（縁は描かない）、線（open）は上下 2 本の横線と左の仕切りの縦線。
  // 元の slidegen は「上下 2 本の横線だけで、左右の縦線は描かない」「左端に短い縦の仕切り線、仕切りの左に id」（visual-flow.mjs の dfd）
  function openShape(n, x0, y0, x1, y1) {
    const hw = LIB.openHeadW(n);
    return { d: `M${x0} ${y0}H${x1}V${y1}H${x0}Z`, open: `M${x0} ${y0}H${x1}M${x0} ${y1}H${x1}${hw ? `M${hw} ${y0}V${y1}` : ''}` };
  }
  // 開いた形の面の不透明度: 元の絵は線だけで面を塗らない（白で塗ると、スイムレーンの灰の帯の上で白い四角の縁が閉じた辺に見える）。
  // 状態の塗りが白から強調の色へ寄るほど濃く塗る（active で 1）。書いた塗り（fill）はそのまま塗る
  const openFillAlpha = (n, fill) => (ownFill(n) ? 1 : accentOf(fill));
  // active の光の色。字の無い丸い点で塗り（fill・ring）を書いたもの（Git のツリーのコミットの点）は塗りの色で光る:
  // 段の色の点が水色に光ると、水色の枝の段の点に見える（線の管の光も芯の色。edges.js の activePaths）。
  // 輪郭の色（tone）を書いた点（matrix の点）・字のある丸・ほかの箱は今の accent（光が強調の印なので）
  const isDot = n => n.kind === 'box' && n.shape === 'circle' && !!(n.fill || n.ring) && !n.tone && !n.solid && !n.translucent &&
    (n.label == null || n.label === '') && !n.sub && !n.icon && !(n.lines && n.lines.length);
  const glowColor = n => (isDot(n) ? ownFill(n) : 'accent');
  // 束（stack）の手前の箱の大きさ（束のずれを除く）。線は手前の箱の辺につなぐ
  const stackOff = n => (n.stack ? STACK.step * STACK.count : 0);
  // 表の中の余白（padScale を書いた表だけ同じ比で。図の大きさ size で大きくした表に仕組みが書く）。字だけ大きくして余白をそのままに
  // すると、行の高さの合計が箱の高さに足りず、表の下に 1 行分ほどの空きができた。余白は整数の px（端数は撮るたびに描き方が変わりうる）。
  // 切り捨てにする（字も切り捨てなので、中身は箱の倍率を超えない。四捨五入では 1.3 倍の行の余白 6.5px が 7px になり、字に合わせた表が箱より大きく出た）
  const padScaleOf = n => (n.kind === 'table' && typeof n.padScale === 'number' && n.padScale > 0 ? n.padScale : 1);
  function tableSpace(n) {
    const s = padScaleOf(n), out = {};
    Object.keys(TABLE).forEach(k => { out[k] = s === 1 ? TABLE[k] : Math.floor(TABLE[k] * s + 1e-9); });
    return out;
  }
  // 行の余白（表は tableSpace、ほかの箱は engine.css のまま）
  const lineSpace = n => (n.kind === 'table' ? tableSpace(n) : LINE_SPACE);
  // padScale の表に入れる style（書かない表・表のほかの箱は null で、CSS のまま。区切りの線は行のあいだの真ん中: 既定 12px で上へ 7px）
  function tableStyle(n) {
    if (n.kind !== 'table' || padScaleOf(n) === 1) return null;
    const T = tableSpace(n);
    return {
      hdr: { padding: `0px ${T.padX}px`, gap: `${T.iconGap}px` },
      lns: { gap: `${T.rowGap}px`, padding: `${T.lnsTop}px ${T.lnsX}px ${T.lnsBottom}px`, '--sep-top': `${-(Math.round(T.rowGap / 2) + 1)}px`, '--sep-x': `${T.sepX}px` },
      row: { padding: `${T.rowPadY}px ${T.rowPadX}px`, gap: `${T.rowGapX}px` },
    };
  }
  const setStyle = (el, st) => Object.entries(st || {}).forEach(([k, v]) => el.style.setProperty(k, v));
  // padScale の表の帯・行の入れ物・行に余白を入れる（書かない表は何もしない＝CSS のまま）
  function padTable(n, hdr, lns) {
    const st = tableStyle(n);
    if (!st) return;
    setStyle(hdr, st.hdr);
    if (!lns) return;
    setStyle(lns, st.lns);
    Array.from(lns.children).forEach(row => setStyle(row, st.row));
  }
  // 表の見出しの帯の高さ（名前の字の高さ＋上下の余白）
  const tableBand = n => Math.round((n.size || 30) * 1.25) + tableSpace(n).bandPadY * 2;
  function shapeOf(n) {
    const i = 2.5, off = stackOff(n), w = n.w - off, h = n.h - off, x0 = i, y0 = i, x1 = w - i, y1 = h - i;
    const s = baseShape(n, x0, y0, x1, y1);
    if (n.ring && n.shape === 'circle') s.core = shapePath('circle', RING_IN, RING_IN, w - RING_IN, h - RING_IN).d;
    if (n.kind === 'table') {
      const r = cornerOf(n, x0, y0, x1, y1), bh = tableBand(n);
      s.band = `M${x0} ${y0 + r}A${r} ${r} 0 0 1 ${x0 + r} ${y0}H${x1 - r}A${r} ${r} 0 0 1 ${x1} ${y0 + r}V${bh}H${x0}Z`;
    }
    // 束の後ろの箱は、手前の箱と同じ形を右下へずらす（後ろほど後ろに描く: backs[0] がすぐ後ろ）
    if (off) s.backs = Array.from({ length: STACK.count }, (_, k) => baseShape(n, x0 + STACK.step * (k + 1), y0 + STACK.step * (k + 1), x1 + STACK.step * (k + 1), y1 + STACK.step * (k + 1)).d);
    return s;
  }
  // 角の丸み。書いた radius は箱の半分までにする（書かない箱は今の 16px・panel 22px のまま。小さい箱の形を変えない）
  const cornerOf = (n, x0, y0, x1, y1) => (typeof n.radius === 'number' ? Math.min(n.radius, (x1 - x0) / 2, (y1 - y0) / 2) : n.kind === 'panel' ? 22 : 16);
  function baseShape(n, x0, y0, x1, y1) {
    const c = 34;
    if (n.shape === 'open') return openShape(n, x0, y0, x1, y1);
    if (n.shape) return shapePath(n.shape, x0, y0, x1, y1, cylRy(n.h));
    if (n.kind === 'doc') {
      return { d: `M${x0 + 12} ${y0}H${x1 - c}L${x1} ${y0 + c}V${y1 - 12}A12 12 0 0 1 ${x1 - 12} ${y1}H${x0 + 12}A12 12 0 0 1 ${x0} ${y1 - 12}V${y0 + 12}A12 12 0 0 1 ${x0 + 12} ${y0}Z`,
        fold: `M${x1 - c} ${y0}V${y0 + c}H${x1}Z` };
    }
    if (n.kind === 'note') return { d: `M${x0} ${y0}H${x1}V${y1 - c}L${x1 - c} ${y1}H${x0}Z`, fold: `M${x1} ${y1 - c}H${x1 - c}V${y1}Z` };
    if (n.kind === 'bubble') return { d: bubblePath(x0, y0, x1, y1, 22, n.tail || 'left') };
    return { d: arcRect(x0, y0, x1, y1, cornerOf(n, x0, y0, x1, y1)) };
  }
  // ✕ の丸と ✓ は、色をテーマの変数で描く（engine.css の --ink・--white）
  const XMARK = '<svg viewBox="0 0 46 46"><circle cx="23" cy="23" r="20" style="fill:var(--ink);stroke:var(--white)" stroke-width="3"/>' +
    '<path d="M15.5 15.5l15 15M30.5 15.5l-15 15" style="stroke:var(--white)" stroke-width="4.5" stroke-linecap="round"/></svg>';
  const CHECK = `<span class="chk">${svgIcon(GLYPH['✓'])}</span>`;
  function defaultIconSize(n) {
    if (n.iconSize) return n.iconSize;
    if (n.kind === 'doc' || n.kind === 'panel') return 44;
    if (n.kind === 'file') return 56;
    if (n.kind === 'icon') return Math.round(Math.min(n.w, n.h - 40) * 0.85);
    if (n.layout === 'row') return Math.round(Math.min(84, n.h - 40));
    return Math.round(clamp(Math.min(n.h * 0.42, n.w * 0.5), 40, 100));
  }
  function defaultIcon(n) { return n.icon || (n.kind === 'person' ? 'person' : n.kind === 'ai' ? 'ai' : n.kind === 'file' ? 'file' : null); }
  // 左上から詰める箱（書類・たとえ話の枠・表）。見出し（hdr）と行（lns）を縦に並べる
  const isHeaded = n => n.kind === 'doc' || n.kind === 'panel' || n.kind === 'table';
  function labelAlign(n) {
    if (n.kind === 'text') return n.align || 'center';
    if (n.layout === 'row' || isHeaded(n) || n.shape === 'flag') return 'left';
    return 'center';
  }
  // label の左に ✓ をぶら下げる場所が要るか（要るなら、左の隣との今のすき間 px を返す）
  function checkRoom(n, hasIcon, willCheck) {
    if (n.static) return null;
    if (n.layout === 'row') return 22;                                         // アイコン（か番号）との間 22px、無ければ左の余白
    if (n.kind === 'table' && willCheck) return hasIcon ? tableSpace(n).iconGap : tableSpace(n).padX - 10; // 帯の左の余白 20px のうち、枠との 10px を残す
    if ((n.kind === 'doc' || n.kind === 'panel') && willCheck) return hasIcon ? 12 : 20;
    return null;
  }
  // 箱の中で真ん中にそろえた label は、ぶら下げた ✓ が枠に近すぎるとき（字が箱の幅いっぱいのとき）だけ、足りない分を右へ寄せる。
  // 組み立てたあとに 1 回だけ測るので、どの状態でも同じ場所（done になっても動かない）
  function offsetIn(x, root) { let l = 0; for (let e = x; e && e !== root; e = e.offsetParent) l += e.offsetLeft; return l; }
  function fitChecks(L) {
    Object.values(L.N).forEach(ref => {
      const n = ref.n, chks = (ref.lbv || []).map(x => x.chk).filter(Boolean);
      if (!chks.length || n.layout === 'row' || isHeaded(n)) return;
      // 開いた形は、仕切りの右から測る（✓ が仕切りの線と左の字にかからない）
      const margin = FRAMELESS.includes(n.kind) ? 0 : CHECK_MARGIN + (n.shape === 'open' ? LIB.openHeadW(n) : 0);
      const left = Math.min(...chks.map(c => offsetIn(c, ref.el)));
      if (left < margin) ref.lbv[0].el.parentElement.style.left = `${Math.ceil(margin - left)}px`;
    });
  }
  // 枠の札の大きさ（tagSize を書いた箱だけ。図の大きさ size で大きくした図の札）: 字の大きさ・高さ・上への出っ張り・角の丸みを
  // engine.css の .tag（字 24px・高さ 46px・上に 23px）と同じ比で。書かない箱は null（CSS のまま。RAG の動画の札は変わらない）
  const TAG = { size: 24, h: 46 };
  function tagStyle(n) {
    if (!(typeof n.tagSize === 'number' && n.tagSize > 0)) return null;
    // 高さと上への出っ張りは整数の px（端数の札は撮るたびに描き方が変わることがある）。出っ張りは切り捨て（高さが奇数でも半分の px に
    // しない。figsize.js の外形の見積もり〈23px × 比〉を超えない）
    const h = Math.round(TAG.h * n.tagSize / TAG.size);
    return { fontSize: `${n.tagSize}px`, height: `${h}px`, top: `${-Math.floor(h / 2)}px`, borderRadius: `${h / 2}px` };
  }
  function placeTag(t, n) {
    Object.assign(t.style, tagStyle(n) || {});
    const dx = Number(n.tagDx) || 0;
    if (n.tagPos === 'right') { t.style.left = 'auto'; t.style.right = `${24 - dx}px`; } else if (n.tagPos === 'center') {
      t.style.left = `calc(50% + ${dx}px)`; t.style.transform = 'translateX(-50%)';
    } else if (dx) t.style.left = `${24 + dx}px`;
  }

  // type の対象: 字を 1 字ずつの span に分ける（✓ の場所・マーカーの下地は外す。✓✕⏸ の絵と {v} は 1 字に数える）
  const SKIP = ['chk', 'lmk', 'lhatch', 'lul', 'lx', 'lt'];
  function splitUnits(root) {
    const units = [];
    const walk = node => {
      Array.from(node.childNodes).forEach(ch => {
        if (ch.nodeType === 3) {
          const frag = document.createDocumentFragment();
          Array.from(ch.nodeValue).forEach(c => {
            if (c === '\n') { frag.appendChild(document.createTextNode('\n')); return; }
            const s = el('span', 'ch');
            s.textContent = c;
            frag.appendChild(s);
            units.push(s);
          });
          node.replaceChild(frag, ch);
        } else if (ch.nodeType === 1) {
          if (SKIP.some(c => ch.classList.contains(c))) return;
          if (ch.classList.contains('gl') || ch.classList.contains('cv')) { ch.classList.add('ch'); units.push(ch); return; }
          walk(ch);
        }
      });
    };
    walk(root);
    return units;
  }
  // 疑似 3D の厚み: 同じ形を右下へ少しずつずらして重ねる（後ろの面ほど濃い）。カメラは動かさない。
  // solid の丸（状態遷移図の開始の黒丸）は付けない: 濃い丸に厚みと影が付くと、丸が 2 つずれて重なった塊に見える（B11）
  // 左右が開いた長方形（open）も付けない: 右の厚みの面が閉じた辺に見え、元の「左右の縦線は描かない」形にならない
  const hasDepth = n => THEME.depth.on && THEME.depth.size > 0 && !FRAMELESS.includes(n.kind) && !FLAT.includes(n.kind) && !n.solid && !n.translucent &&
    n.shape !== 'open';
  function depthLayers(svg, d) {
    const out = [];
    for (let i = 0; i < DEPTH_LAYERS; i++) { const p = svgEl('path', { d, 'stroke-linejoin': 'round' }); svg.appendChild(p); out.push(p); }
    return out.reverse(); // out[0] がいちばん手前の面
  }
  // k: 厚みの割合（0〜1）。sideColor: 厚みの面の色（paintOf の side）。stroke・sw: いちばん奥の面の縁。size: その箱の厚み（px）
  function applyDepth(svg, sides, sideColor, stroke, sw, k, size) {
    const D = THEME.depth, on = k > 0.02;
    const side = rgbStr(sideColor);
    sides.forEach((p, i) => {
      const o = (size * k * (i + 1) / sides.length).toFixed(2);
      p.setAttribute('transform', `translate(${o} ${o})`);
      p.setAttribute('fill', side);
      p.setAttribute('opacity', on ? '1' : '0');
      const last = i === sides.length - 1;
      p.setAttribute('stroke', last ? rgbStr(stroke) : 'none');
      p.setAttribute('stroke-width', last ? sw.toFixed(2) : '0');
    });
    svg.style.filter = on && D.shadow > 0 ?
      `drop-shadow(0 ${(size * 0.9 * k).toFixed(1)}px ${(size * 1.6 * k).toFixed(1)}px ${rgbaStr('shade', D.shadow * k)})` : 'none';
  }

  // 箱に要る大きさの見積もり（build の注意に使う。DOM を使わない）。字の幅は全角 1 字＝字の大きさ（textUnits）で数える。
  // labels: label と差し替えの候補（{ text, size }）・willCheck: done になって ✓ が出るか・m: 字と枠の余白（MARGIN）。返す w・h は「字と枠の余白」を含む
  // 束（stack）の箱は、中身の見積もりに束のずれ（右下へ 2 枚分）を足す
  function contentNeed(n, labels, willCheck, m, units) {
    const r = innerNeed(n, labels, willCheck, m, units), off = stackOff(n);
    return off && (r.w || r.h) ? { w: r.w + off, h: r.h + off } : r;
  }
  function innerNeed(n, labels, willCheck, m, units) {
    // 等幅の字（font: 'mono'）は lib.js の monoUnits（英数字と記号 0.6 字・半角カナ 0.5 字。線の札・型と同じ見積もり）で数える
    const mono = n.font === 'mono' ? LIB.monoUnits : units;
    const lines = s => String(s == null ? '' : s).split('\n');
    const widest = (s, size, u) => Math.max(0, ...lines(s).map(x => (u || units)(x))) * size;
    const lbs = labels.filter(v => v && v.text !== '' && v.text != null);
    const labW = Math.max(0, ...lbs.map(v => widest(v.text, v.size || n.size || 30, n.kind === 'text' ? mono : units)));
    const labH = Math.max(0, ...lbs.map(v => lines(v.text).length * (v.size || n.size || 30) * 1.25));
    const S = Math.max(30, ...lbs.map(v => v.size || n.size || 30));
    const subSize = n.subSize || 24, lineSize = n.lineSize || 24;
    const subW = n.sub ? widest(n.sub, subSize, mono) : 0, subH = n.sub ? lines(n.sub).length * subSize * 1.4 : 0;
    const ls = n.lines || [], R = lineSpace(n);
    const lnW = Math.max(0, ...ls.map(l => mono(String(l.text || '')) * lineSize + (l.tag ? units(String(l.tag)) * lineSize + lineSize * 1.16 + R.rowGapX : 0) + R.rowPadX * 2));
    const lnH = ls.length ? ls.reduce((a, l) => a + lines(l.text).length * lineSize * 1.3 + R.rowPadY * 2, 0) + (ls.length - 1) * R.rowGap : 0;
    const icon = defaultIcon(n) ? defaultIconSize(n) : 0;
    if (!lbs.length && !n.sub && !ls.length && !icon) return { w: 0, h: 0 }; // 中身の無い箱（地図の点など）
    const hang = willCheck && !n.static && lbs.length ? HANG * S : 0;
    const textH = labH + (n.sub ? 6 + subH : 0);
    const C = { labW, subW, lnW, lnH, textH, icon, hang, ls, lineSize, willCheck };
    if (n.kind === 'table') return tableNeed(n, C, m);
    if (n.kind === 'doc' || n.kind === 'panel') {
      const top = n.kind === 'panel' ? 34 : PAD.doc[0];
      const hdrW = (icon ? icon + 12 : 0) + labW + (willCheck ? hang : 0), hdrH = Math.max(icon, textH);
      return { w: PAD.doc[1] + Math.max(hdrW, lnW + (willCheck ? lineSize * 1.08 + 10 : 0)) + m.padX, h: top + hdrH + (ls.length ? 8 + lnH : 0) + m.padY };
    }
    return asideNeed(n, flowNeed(n, C, m), m, units);
  }
  // 横に並べる箱（layout row）と、真ん中にそろえる箱
  function flowNeed(n, C, m) {
    const { labW, subW, lnW, lnH, textH, icon, hang, ls } = C;
    if (n.layout === 'row') {
      const numW = n.num != null ? 72 : 0;
      return { w: PAD.row[1] + numW + (icon ? icon + 22 : 0) + hang + Math.max(labW, subW, lnW) + m.padX, h: Math.max(icon, textH + (ls.length ? 6 + lnH : 0)) + m.padY * 2 };
    }
    // 真ん中にそろえる箱: ✓ は label の左にぶら下がるので、左右とも ✓ の幅を空ける（label がずれずに収まる幅）
    const w = Math.max(labW + hang * 2, subW, lnW) + m.padX * 2;
    const h = (icon ? icon + (textH || lnH ? 8 : 0) : 0) + textH + (ls.length ? (textH ? 8 : 0) + lnH : 0) + m.padY * 2;
    return shapeNeed(n, w, h);
  }
  // 表: 見出しの帯（名前の高さ＋上下の余白）＋行の入れ物（上下の余白と、行のあいだの区切りのすき間）
  function tableNeed(n, C, m) {
    const T = tableSpace(n);
    const hdrW = T.padX + (C.icon ? C.icon + T.iconGap : 0) + C.labW + (C.willCheck ? C.hang + HANG_GAP : 0) + m.padX;
    const band = Math.max(tableBand(n), C.icon + T.bandPadY * 2);
    return { w: Math.max(hdrW, T.lnsX * 2 + C.lnW + (C.willCheck ? C.lineSize * 1.08 + T.rowGapX : 0)), h: band + (C.ls.length ? T.lnsTop + C.lnH + T.lnsBottom : m.padY) };
  }
  // 右の字（aside）: row の箱は右の端に並べるので幅に足し、ほかの箱は字の下に右寄せで置くので高さに足す
  // 右の字の大きさ（aside.size を書けばそれ。図の大きさ size で大きくした図が書く）
  const asideSize = a => (a && typeof a.size === 'number' && a.size > 0 ? a.size : ASIDE.size);
  function asideNeed(n, r, m, units) {
    if (!n.aside || !n.aside.text) return r;
    const size = asideSize(n.aside), w = units(String(n.aside.text)) * size + ASIDE.pad * 2;
    if (n.layout === 'row') return { w: r.w + w + ASIDE.gap, h: r.h };
    return { w: Math.max(r.w, w + m.padX * 2), h: r.h + size * 1.3 + 10 + 8 };
  }
  // 形のある箱: 字と枠の余白は内側の四角で取る（丸は √2 倍・ひし形は 2 倍・円柱はふたと底〈ふたの楕円の 3 つ分〉だけ高い・旗はとがりの分だけ広い）
  function shapeNeed(n, w, h) {
    if (n.shape === 'cylinder') return { w, h: h + cylRy(n.h || 0) * 3 };
    if (n.shape === 'flag') return { w: w + (n.h || h) * FLAG_TIP, h };
    if (LIB.isTrap(n.shape)) return { w: w + LIB.trapSlant(n.h || h) * 2, h };
    if (n.shape === 'open') return { w: w + LIB.openHeadW(n), h }; // 仕切りの左の字の分
    const k = SHAPE_FIT[n.shape] || 1;
    return { w: w * k, h: h * k };
  }

  // 枠の SVG: 厚みの面 → 束の後ろの箱 → 光彩・下地・面と輪郭 → 表の帯と、その上にもう一度輪郭 → 輪の白い中心 → 斜線の網 → 折れ角・ふたの縁
  function buildSkin(n, ref) {
    const shape = shapeOf(n), path = (d, a) => svgEl('path', { d, 'stroke-linejoin': 'round', ...a });
    const svg = svgEl('svg', { class: 'skin', width: n.w, height: n.h, viewBox: `0 0 ${n.w} ${n.h}` });
    const backs = shape.backs || [];
    // 束の厚みは、いちばん後ろの箱にだけ付ける（手前の箱どうしのあいだに厚みの面を挟まない）
    if (hasDepth(n)) { ref.sides = depthLayers(svg, backs.length ? backs[backs.length - 1] : shape.d); ref.depthSize = Math.min(THEME.depth.size, Math.min(n.w, n.h) * DEPTH_RATIO); }
    if (backs.length) ref.backs = backs.slice().reverse().map(d => path(d));
    const edge = shape.open || shape.d, glow = glowColor(n); // 開いた形の光と下地は、描く線（上下と仕切り）に沿わせる
    ref.glow = path(edge, { fill: 'none', stroke: glow === 'accent' ? THEME.hex.accent : rgbStr(paintColor(glow)) });
    ref.under = path(edge, { fill: 'none', stroke: THEME.hex.onAccent });
    ref.main = path(shape.d);
    ref.hatch = path(shape.d, { fill: 'url(#ep-hatch)', stroke: 'none' });
    if (shape.band) { ref.band = path(shape.band, { stroke: 'none' }); ref.outline = path(shape.d, { fill: 'none' }); }
    if (shape.core) ref.core = path(shape.core, { stroke: 'none' });
    [...(ref.backs || []), ref.glow, ref.under, ref.main, ref.band, ref.outline, ref.core, ref.hatch].forEach(p => { if (p) svg.appendChild(p); });
    if (shape.fold) { ref.fold = path(shape.fold, { fill: THEME.hex.white }); svg.appendChild(ref.fold); }
    if (shape.rim) { ref.rim = path(shape.rim, { fill: 'none' }); svg.appendChild(ref.rim); }
    if (shape.open) { ref.open = path(shape.open, { fill: 'none', 'stroke-linecap': 'round' }); svg.appendChild(ref.open); }
    ref.el.appendChild(svg);
    ref.svg = svg;
  }
  // 中身の入れ物の余白: 円柱はふたと底、旗はとがりの分（字は左寄せ）、束は後ろの箱の分を除いて、手前の箱の中に置く
  function fitBody(n, body) {
    if (n.shape === 'cylinder') { const r = cylRy(n.h); body.style.paddingTop = `${Math.round(r * 2 + 12)}px`; body.style.paddingBottom = `${Math.round(r + 12)}px`; }
    if (n.shape === 'open') body.style.paddingLeft = `${LIB.openHeadW(n) + PAD.box[1]}px`; // 字は仕切りの右
    if (n.shape === 'flag') {
      body.style.alignItems = 'flex-start';
      body.style.textAlign = 'left';
      body.style.paddingRight = `${Math.round(PAD.box[1] + (n.h - 5) * FLAG_TIP)}px`;
    }
    const off = stackOff(n);
    if (off) { body.style.right = `${off}px`; body.style.bottom = `${off}px`; }
  }
  // 右の字（aside）: 箱の右に寄せた薄い字。行（lines）と同じ作りにして、自分の名前（id）で行と同じように出し入れ・印を付けられるようにする。
  // 色は muted の灰に固定（状態の字の色は行の入れ物に入るので、字の span に直に入れて上書きされないようにする）
  function buildAside(a, body, host) {
    const row = el('div', 'ln aside', `<div class="lhatch"></div><div class="lmk"></div><div class="lul"></div><span class="lt-text">${rich(a.text)}</span><span class="lx">${XMARK}</span>`);
    const text = row.querySelector('.lt-text'), x = row.querySelector('.lx');
    text.style.color = rgbStr(paintColor('muted'));
    if (asideSize(a) !== ASIDE.size) row.style.fontSize = `${asideSize(a)}px`; // 書かない右の字は CSS の 24px のまま
    x.style.display = 'none'; // 状態（problem）が来るまで ✕ は出さない
    body.appendChild(row);
    return { el: row, tone: 'dark', hatch: row.querySelector('.lhatch'), mk: row.querySelector('.lmk'), ul: row.querySelector('.lul'),
      chk: null, lt: null, x, text, cvs: [], units: null, host };
  }

  // 左右が開いた長方形の仕切りの左の字（DFD の保管所の id）。色は箱の字の色（状態の色）を受け継ぐ
  function buildOpenHead(n) {
    const hd = el('div', 'ohead', rich(n.head)), hw = LIB.openHeadW(n);
    Object.assign(hd.style, { position: 'absolute', left: '0px', top: '0px', width: `${hw}px`, height: `${n.h}px`, display: 'flex',
      alignItems: 'center', justifyContent: 'center', fontSize: `${n.size || 30}px`, fontWeight: '800', whiteSpace: 'pre' });
    return hd;
  }
  // opt: variants（label の候補）・check（label に ✓ を出すことがある）・lineCheck（行に ✓ を出すことがある）・xBadge（frame の ✕ をバッジで出している）・
  //      typed（type で 1 字ずつ出すノード・行の id の集合）
  function buildNode(n, opt) {
    const o = opt || {};
    const box = el('div', `nd k-${n.kind}${n.layout === 'row' ? ' row' : ''}${n.font === 'mono' ? ' mono' : ''}`);
    place(box, n.x, n.y, n.w, n.h);
    const ref = { el: box, n, lines: {}, lbv: [], cvs: [], units: null };
    if (!FRAMELESS.includes(n.kind)) buildSkin(n, ref);
    if (n.kind === 'logo') {
      const bw = n.w * 0.26, g = (n.w - bw * 3) / 2, h = THEME.hex;
      box.innerHTML = `<svg width="${n.w}" height="${n.h}" style="position:absolute;left:0;top:0"><rect x="0" y="0" width="${bw}" height="${n.h}" fill="${h.ink}"/>` +
        `<rect x="${bw + g}" y="${n.h / 2}" width="${bw}" height="${n.h / 2}" fill="${h.gray}"/><rect x="${(bw + g) * 2}" y="0" width="${bw}" height="${n.h}" fill="${h.accent}"/></svg>`;
      return ref;
    }
    const tagText = n.kind === 'frame' ? (n.tag || n.label) : n.kind === 'panel' ? (n.tag || 'たとえるなら') : n.tag;
    if (tagText) { ref.tag = el('div', 'tag', rich(tagText)); placeTag(ref.tag, n); box.appendChild(ref.tag); }
    if (n.kind === 'frame') {
      if (!o.xBadge) { ref.xm = el('div', 'xm', XMARK); box.appendChild(ref.xm); }
      return ref;
    }
    const body = el('div', 'body');
    fitBody(n, body);
    const align = labelAlign(n);
    if (n.kind === 'text') {
      body.style.alignItems = { left: 'flex-start', right: 'flex-end' }[n.align] || 'center';
      body.style.textAlign = n.align || 'center';
    }
    if (n.layout === 'row' && (n.align === 'center' || n.align === 'right')) body.style.justifyContent = n.align === 'center' ? 'center' : 'flex-end';
    const icon = defaultIcon(n);
    const iconRight = n.layout === 'row' && n.iconSide === 'right';
    if (n.num != null) { ref.num = el('div', 'num', esc(n.num)); (n.layout === 'row' ? body : box).appendChild(ref.num); }
    const iconEl = icon ? el('div', 'ic', svgIcon(ICONS[icon] || '', defaultIconSize(n))) : null;
    const txt = el('div', 'txt');
    if (n.kind === 'text') txt.style.alignItems = body.style.alignItems;
    const vars = o.variants || [{ text: n.label == null ? '' : String(n.label), size: n.size, mark: n.mark }];
    if (vars.some(v => v.text !== '')) {
      // label の候補を同じ場所に重ねる（grid の 1 マス）。箱の中の場所はいちばん大きい候補の分になる
      const wrap = el('div', 'lbw');
      wrap.style.justifyItems = { left: 'start', right: 'end' }[align] || 'center';
      vars.forEach(v => {
        const lbv = el('div', 'lbv', `<div class="lmk"></div><div class="lb">${o.check ? CHECK : ''}${rich(v.text, v.mark)}</div>`);
        const lb = lbv.querySelector('.lb');
        const size = v.size || n.size;
        if (size) lb.style.fontSize = `${size}px`;
        if (n.weight) lb.style.fontWeight = n.weight;
        wrap.appendChild(lbv);
        ref.lbv.push({ el: lbv, lb, lmk: lbv.querySelector('.lmk'), chk: lbv.querySelector('.chk'), units: null });
      });
      ref.lb = ref.lbv[0].lb;
      txt.appendChild(wrap);
      const room = checkRoom(n, !!iconEl && !iconRight, o.check);
      if (room != null) {
        const S = Math.max(...vars.map(v => v.size || n.size || 30));
        const extra = Math.max(0, Math.ceil(HANG * S + HANG_GAP - room));
        if (extra) txt.style.marginLeft = `${extra}px`;
      }
    }
    if (n.sub) {
      ref.sb = el('div', 'sb', rich(n.sub));
      if (n.subSize) ref.sb.style.fontSize = `${n.subSize}px`;
      txt.appendChild(ref.sb);
    }
    let lns = null;
    if (n.lines && n.lines.length) {
      lns = el('div', 'lns');
      n.lines.forEach(l => {
        const row = el('div', o.lineCheck ? 'ln cslot' : 'ln');
        if (n.lineSize) row.style.fontSize = `${n.lineSize}px`;
        const tone = LINE_TONES.includes(l.tagTone) ? l.tagTone : 'dark';
        row.innerHTML = `<div class="lhatch"></div><div class="lmk"></div><div class="lul"></div>${o.lineCheck ? CHECK : ''}` +
          `${l.tag ? `<span class="lt tone-${tone}">${rich(l.tag)}</span>` : ''}<span class="lt-text">${rich(l.text)}</span><span class="lx">${XMARK}</span>`;
        lns.appendChild(row);
        const text = row.querySelector('.lt-text');
        ref.lines[l.id] = { el: row, tone, hatch: row.querySelector('.lhatch'), mk: row.querySelector('.lmk'), ul: row.querySelector('.lul'),
          chk: row.querySelector('.chk'), lt: row.querySelector('.lt'), x: row.querySelector('.lx'), text,
          cvs: Array.from(text.querySelectorAll('.cv')), units: o.typed && o.typed.has(l.id) ? splitUnits(text) : null, host: ref };
      });
    }
    if (isHeaded(n)) {
      const hdr = el('div', 'hdr');
      if (iconEl) hdr.appendChild(iconEl);
      hdr.appendChild(txt);
      body.appendChild(hdr);
      if (n.kind === 'table') { hdr.style.height = `${tableBand(n)}px`; ref.hdr = hdr; padTable(n, hdr, lns); }
      if (lns) body.appendChild(lns);
    } else {
      if (iconEl && !iconRight) body.appendChild(iconEl);
      body.appendChild(txt);
      if (iconEl && iconRight) { iconEl.style.marginLeft = 'auto'; body.appendChild(iconEl); }
      if (lns) (n.layout === 'row' ? txt : body).appendChild(lns);
    }
    if (n.aside && n.aside.text != null) ref.lines[n.aside.id] = buildAside(n.aside, body, ref);
    box.appendChild(body);
    ref.body = body;
    if (n.shape === 'open' && n.head) box.appendChild(buildOpenHead(n));
    if (!FRAMELESS.includes(n.kind) || n.kind === 'icon' || n.kind === 'text') {
      ref.xm = el('div', 'xm', XMARK);
      if (stackOff(n)) ref.xm.style.right = `${stackOff(n) - 20}px`; // 束は手前の箱の右上に付ける
      if (n.kind === 'icon' && iconEl) iconEl.appendChild(ref.xm); else box.appendChild(ref.xm); // icon は絵の右上に付ける
    }
    // count の数の入れ物（label・sub の {v}）と、type の字
    ref.cvs = Array.from(txt.querySelectorAll('.lbv .cv, .sb .cv'));
    if (o.typed && o.typed.has(n.id)) ref.lbv.forEach(x => { x.units = splitUnits(x.lb); });
    return ref;
  }

  // ---------------------------------------------------------------- 色の決め方（DOM を使わない。テストが直に見る）
  // v（状態の見た目を混ぜたもの）と箱の項目から、そのコマの色と太さを決める。新しい項目を書かない箱は v のまま（今と同じ見た目）。
  // 返すもの: fill 面・stroke 輪郭・sw 太さ・dash・glow・under・depth（v のまま）・fg 字・ac アイコンの強調・tag 枠の札 [塗り, 字, 縁]・
  //          k 面の強調らしさ（label の mark と中の行の下線）・side 厚みの面・band と bandFg（表の帯と、その上の名前）
  function paintOf(n, v) {
    const idl = clamp(v.idl, 0, 1), own = ownFill(n);
    // 書いた塗りは状態で変えない（active も塗りのまま、縁と光だけ v に従う）。idle だけは今の点線の白へ寄せる
    const fill = n.solid ? v.stroke : own ? mixColor(paintColor(own), 'white', idl) : v.fill;
    const grayFrame = n.kind === 'frame' && n.tone === 'gray';
    const p = {
      fill, stroke: n.tone && n.kind !== 'text' ? paintColor(n.tone) : v.stroke,
      sw: grayFrame ? GRAY_FRAME_W : v.sw + (n.thick ? THICK : 0),
      dash: v.dash, glow: grayFrame ? 0 : v.glow, under: grayFrame ? 0 : v.under, depth: v.depth, hatch: v.hatch,
      fg: fgOf(n, v, own, idl), ac: own ? mixColor(own === 'accent' ? 'white' : 'accent', 'gray', idl) : v.ac,
      tag: tagOf(n, v, idl), k: FRAMELESS.includes(n.kind) ? 0 : accentOf(own ? fill : v.fill), side: sideOf(n, own, fill),
    };
    if (n.translucent) return { ...p, ...glassOf(n, v, idl) };
    return n.kind === 'table' ? { ...p, ...bandOf(v, idl) } : p;
  }
  // 半透明の円: 書いた塗り（既定 accent）を半透明に。plain は縁なし、idle は点線の縁で塗りを薄く、active は縁と光で塗りを濃く。
  // alpha（面の不透明度）と edge（縁の不透明度）は、この箱だけが持つ（applySkin が書いたときだけ属性を付ける）
  function glassOf(n, v, idl) {
    const act = clamp(v.glow, 0, 1), T = TRANSLUCENT;
    return { fill: paintColor(n.fill || 'accent'), alpha: LIB.lerp(LIB.lerp(T.alpha, T.idle, idl), T.active, act), edge: clamp(idl + act, 0, 1) };
  }
  // 字の色: 字だけの箱は tone の色、warn の箱は warn、塗った箱は塗りの上の字の色（idle は灰）
  function fgOf(n, v, own, idl) {
    if (n.kind === 'text') return n.tone ? paintColor(n.tone) : v.fg;
    if (n.tone === 'warn') return 'warn';
    return own ? mixColor(textOn(own), 'gray', idl) : v.fg;
  }
  // 枠の上の札: lime・light は行の札と同じ色（idle は白に灰）。dark（既定）は今の見た目の表のまま
  function tagOf(n, v, idl) {
    const on = n.tagTone && n.tagTone !== 'dark' ? LINE_TAG[n.tagTone] : null;
    return on ? on.map((c, i) => mixColor(c, LINE_TAG_IDLE[i], idl)) : [v.tgF, v.tgT, v.tgL];
  }
  // 厚みの面: 束はいちばん後ろの白い箱から、ink の塗りは ink を白に寄せた色、ほかは塗りを shade に混ぜた色（今の作り）
  function sideOf(n, own, fill) {
    if (n.stack) return mixColor('white', 'shade', THEME.depth.side);
    if (own === 'ink') return mixColor('ink', 'white', INK_SIDE);
    return mixColor(fill, 'shade', THEME.depth.side);
  }
  // 表の帯: 既定は accentTint、active（見た目の表の塗りが強調の色）で accent、idle は白。帯の上の名前は強調の上の字の色
  function bandOf(v, idl) {
    const k = accentOf(v.fill);
    return { band: mixColor(mixColor(paintColor('accentTint'), 'accent', k), 'white', idl), bandFg: mixColor(mixColor('ink', 'onAccent', k), 'gray', idl) };
  }

  // lv: label の候補ごとの不透明度（候補が 1 つなら null）
  function applyNode(ref, n, v, o, lv) {
    const p = paintOf(n, v);
    // 中の行（applyLine）が、箱の本当の塗りの強調らしさと字の色を使う（表の行は白地の上なので active でもマーカー・ink の字）。
    // lookFg は見た目の表の字の色（行が受け継いだ色かを見分ける）。字の色を変えない箱では持たない
    ref.paint = sameColor(p.fg, v.fg) ? p : { ...p, lookFg: v.fg };
    ref.el.style.opacity = o.toFixed(3);
    ref.el.style.display = o < 0.002 ? 'none' : '';
    ref.el.style.color = rgbStr(p.fg);
    ref.el.style.setProperty('--caret', rgbStr(p.fg));
    ref.el.style.setProperty('--ac', rgbStr(p.ac));
    // label の mark: 強調の塗りの上では下線（強調の上の字の色）、ほかは強調の色のマーカー。idle では出さない
    ref.el.style.setProperty('--mkc', rgbaStr('accent', v.mkOn * (1 - p.k) * THEME.markOpacity));
    ref.el.style.setProperty('--mku', rgbaStr('onAccent', v.mkOn * p.k));
    if (ref.main) applySkin(ref, n, p);
    if (ref.hdr && p.bandFg) ref.hdr.style.color = rgbStr(p.bandFg);
    [[ref.tag, p.tag], [ref.num, [v.tgF, v.tgT, v.tgL]]].forEach(([t, c]) => {
      if (!t) return;
      t.style.background = rgbStr(c[0]);
      t.style.color = rgbStr(c[1]);
      t.style.borderColor = rgbStr(c[2]);
    });
    if (ref.xm) ref.xm.style.opacity = v.x.toFixed(3);
    ref.lbv.forEach((x, i) => {
      x.el.style.opacity = (lv ? lv[i] : 1).toFixed(3);
      if (x.chk) x.chk.style.opacity = v.check.toFixed(3);
      x.lmk.style.opacity = FRAMELESS.includes(n.kind) ? v.mk.toFixed(3) : '0';
    });
  }
  // 枠の形（塗り・線・点線・光彩・斜線の網・折れ角・円柱のふたの縁・厚み）。p は paintOf の色と太さ（thick・solid・tone もそこで決まる）
  function applySkin(ref, n, p) {
    const sw = p.sw, dash = p.dash ? (CONTAINERS.includes(n.kind) ? '14 10' : '11 9') : 'none';
    ref.main.setAttribute('fill', rgbStr(p.fill));
    ref.main.setAttribute('stroke', rgbStr(p.stroke));
    ref.main.setAttribute('stroke-width', sw.toFixed(2));
    ref.main.setAttribute('stroke-dasharray', dash);
    ref.under.setAttribute('stroke-width', (sw + 4).toFixed(2));
    ref.under.setAttribute('opacity', p.under.toFixed(3));
    ref.glow.setAttribute('stroke-width', (sw + 16).toFixed(2));
    ref.glow.setAttribute('opacity', (p.glow * 0.45).toFixed(3));
    ref.hatch.setAttribute('opacity', p.hatch.toFixed(3));
    if (ref.open) { // 開いた形は縁を open の線（上下と仕切り）で描き、面は強調の色のときだけ塗る
      ref.main.setAttribute('stroke', 'none');
      ref.main.setAttribute('fill-opacity', openFillAlpha(n, p.fill).toFixed(3));
    }
    [ref.fold, ref.rim, ref.outline, ref.open].forEach(x => {
      if (!x) return;
      x.setAttribute('stroke', rgbStr(p.stroke));
      x.setAttribute('stroke-width', sw.toFixed(2));
      if (x !== ref.fold) x.setAttribute('stroke-dasharray', dash);
    });
    applyExtras(ref, p, dash);
    if (p.alpha != null) { ref.main.setAttribute('fill-opacity', p.alpha.toFixed(3)); ref.main.setAttribute('stroke-opacity', p.edge.toFixed(3)); }
    if (ref.sides) applyDepth(ref.svg, ref.sides, p.side, p.stroke, sw, p.depth, ref.depthSize);
  }
  // 部品の面: 表の帯（band）・輪の白い中心（core）・束の後ろの箱（backs。状態の塗りを使わず白地。輪郭は手前の箱と同じ色と点線）
  function applyExtras(ref, p, dash) {
    if (ref.band) ref.band.setAttribute('fill', rgbStr(p.band));
    if (ref.core) ref.core.setAttribute('fill', rgbStr('white'));
    (ref.backs || []).forEach(b => {
      b.setAttribute('fill', rgbStr('white'));
      b.setAttribute('stroke', rgbStr(p.stroke));
      b.setAttribute('stroke-width', String(BACK_SW));
      b.setAttribute('stroke-dasharray', dash);
    });
  }
  // k: 親の塗りの強調らしさ（0〜1）。強調の塗りの上では、active の行はマーカーではなく下線にする。
  // 親の箱が描いたコマの色（host.paint。renderNodes が renderLines より先に描く）があれば、そちらの k を使う（書かない箱では同じ値）
  function applyLine(lr, v, o, k0) {
    const k = lr.host && lr.host.paint ? lr.host.paint.k : k0, fg = lineFg(lr, v);
    lr.el.style.opacity = o.toFixed(3);
    lr.el.style.color = rgbStr(fg);
    lr.el.style.setProperty('--caret', rgbStr(fg));
    lr.mk.style.opacity = (v.mk * (1 - k)).toFixed(3);
    lr.ul.style.opacity = (v.mk * k).toFixed(3);
    lr.hatch.style.opacity = v.hatch.toFixed(3);
    lr.x.style.display = v.x > 0.02 ? '' : 'none';
    lr.x.style.opacity = v.x.toFixed(3);
    if (lr.chk) lr.chk.style.opacity = v.check.toFixed(3);
    if (lr.lt && lr.tone !== 'none') { // 見えない札は色を塗らない（CSS の visibility: hidden）
      const on = LINE_TAG[lr.tone];
      const c = i => rgbStr(mixColor(on[i], LINE_TAG_IDLE[i], clamp(v.idl, 0, 1)));
      lr.lt.style.background = c(0);
      lr.lt.style.color = c(1);
      lr.lt.style.borderColor = c(2);
    }
  }
  // 行の字の色: 状態を書かない行は親の見た目の表の字の色を受け継ぐ（engine.js の renderLines）。親が塗った箱・表で、その色が
  // 面の上の字の色と違うとき（lookFg を持つとき）は、受け継いだ色（lookFg と同じ色）だけを親の本当の字の色にする。行が自分の状態の色なら、そのまま
  function lineFg(lr, v) {
    const hp = lr.host && lr.host.paint;
    return hp && hp.lookFg && sameColor(v.fg, hp.lookFg) ? hp.fg : v.fg;
  }
  const sameColor = (a, b) => { const A = LIB.rgbOf(a), B = LIB.rgbOf(b); return [0, 1, 2].every(i => Math.abs(A[i] - B[i]) < 1e-6); };
  // type: c（0〜1）の割合だけ字を出す。打っている途中は、次の字の左に字の色の縦棒（カーソル）
  function applyUnits(units, c) {
    if (!units) return;
    const n = units.length, shown = c >= 1 ? n : Math.floor(clamp(c, 0, 1) * n + 1e-6);
    units.forEach((u, i) => {
      const caret = i === shown && c > 0 && c < 1;
      u.style.opacity = i < shown || caret ? '1' : '0';
      u.style.color = caret ? 'transparent' : '';
      u.classList.toggle('caret', caret);
    });
  }
  function applyCount(cvs, text) { cvs.forEach(x => { if (x.textContent !== text) x.textContent = text; }); }

  // count の数の入れ物に、いちばん広い数の幅を最初に取っておく（数が変わっても字と ✓ の場所が動かない。右揃え）
  function reserveCounts(L) {
    const tos = {};
    L.sc.steps.forEach(s => (s.motion || []).forEach(m => { if (m.do === 'count') (tos[m.on] = tos[m.on] || []).push(m.to); }));
    const reserve = (cvs, id, def) => {
      if (!cvs || !cvs.length) return;
      const texts = [typeof def.value === 'number' ? def.value : 0].concat(tos[id] || []).map(v => LIB.fmtNum(v, L.P.digits[id]));
      cvs.forEach(cv => {
        const w = Math.max(...texts.map(t => { cv.textContent = t; return cv.offsetWidth; }));
        cv.style.minWidth = `${Math.ceil(w)}px`;
        cv.textContent = '';
      });
    };
    L.sc.nodes.forEach(n => {
      const ref = L.N[n.id];
      reserve(ref.cvs, n.id, n);
      (n.lines || []).forEach(l => reserve(ref.lines[l.id] && ref.lines[l.id].cvs, l.id, l));
    });
  }
  // 真ん中寄せの枠の札（tagPos: 'center'）は、大きさが分かってから left を px で決め、% の transform を外す（止まった要素に % の transform を残さない）
  function settleTags(L) {
    Object.values(L.N).forEach(ref => {
      if (!ref.tag || ref.n.tagPos !== 'center') return;
      ref.tag.style.left = `${(ref.n.w - ref.tag.offsetWidth) / 2 + (Number(ref.n.tagDx) || 0)}px`;
      ref.tag.style.transform = '';
    });
  }
  // 行の場所を測る（組み立てたあとに 1 回だけ。reorder の行き先と、行のバッジ・ripple の場所に使う）
  function measureLines(L) {
    Object.values(L.N).forEach(ref => Object.values(ref.lines).forEach(lr => {
      let x = lr.el.offsetLeft, y = lr.el.offsetTop;
      for (let p = lr.el.offsetParent; p && p !== ref.el; p = p.offsetParent) { x += p.offsetLeft; y += p.offsetTop; }
      lr.box = { x, y, w: lr.el.offsetWidth, h: lr.el.offsetHeight };
    }));
  }
  // 組み立てたあと、場面を出したまま 1 回だけ測って場所を決める（この順で: 数の幅 → 真ん中の札 → ✓ の場所 → 行の場所）
  function settleLayout(L) {
    reserveCounts(L);
    settleTags(L);
    fitChecks(L);
    measureLines(L);
  }

  // ✓ の場所を取る箱か。done になる箱は自分の ✓ の場所を取る。表（kind table）は、同じ場面のどれかの表が done になるなら全部の表で取る
  // （表ごとに決めると、done になる表だけ帯の名前が ✓ の分右へずれ、同じ段の表の名前の頭がそろわない。erd の依頼）
  function reservesCheck(n, nodes, isDone) {
    if (n.static) return false;
    if (isDone(n.id)) return true;
    return n.kind === 'table' && nodes.some(m => m.kind === 'table' && !m.static && isDone(m.id));
  }

  global.EP.nodes = {
    HANG, HANG_GAP, TONES, LINE_TONES, reservesCheck, CONTAINERS, FRAMELESS, LOOK, CONTAINER_ACTIVE, LINE_LOOK, PAD, THICK, contentNeed,
    buildNode, applyNode, applyLine, applyUnits, applyCount, fitChecks, settleLayout, XMARK,
    // 第 2 回の箱の部品（build の値の検査と、テストが使う）
    FILLS, BOX_TONES, TRANSLUCENT, STACK, FLAG_TIP, TABLE, paintColor, paintOf, shapeOf, labelAlign, hasDepth, tableBand, lineFg, openFillAlpha,
    // 図の大きさ（figures の size）で使う: 書いていないアイコンの大きさ・アイコンの有無・枠の札の大きさ・右の字の大きさ・光の色・表の中の余白
    defaultIconSize, defaultIcon, tagStyle, asideSize, ASIDE, glowColor, tableStyle,
  };
})(typeof window !== 'undefined' ? window : globalThis);
