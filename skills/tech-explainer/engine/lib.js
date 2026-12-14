/* 解説動画エンジンの共通の部品（engine/lib.js）。テーマの色・イージング・字の組み立て・DOM の部品・線の形。
 * nodes.js・shapes.js・motion.js・engine.js が global.EP.lib を使う。build.mjs が icons.js の次に読み込む。
 * テーマは build.mjs が埋め込む EXPLAINER.theme（スキルの themes/<名前>.json）から決める。無いとき（build の検証など）は tech の色。
 * ここには DOM を作る関数もあるが、呼ばれたときにだけ document を使う（build は vm で読み込んで定数と検証の関数だけを使う）。
 */
(function (global) {
  'use strict';
  if (!global.EP_ICONS) throw new Error('engine/icons.js を engine/lib.js より先に読み込む');
  const { ICONS, GLYPH } = global.EP_ICONS;
  const W = 1920, H = 1080;
  const GAP = 10, ARROW_L = 18, ARROW_W = 11;
  const TAIL = 24; // 吹き出しのしっぽが箱の外に出る長さ（bubblePath の o と同じ）

  // ---------------------------------------------------------------- テーマ
  // 色の役: ink 字・枠・線／gray 未実行（idle）／accent 強調（active の塗り・マーカー・伸びる線）／white 箱の塗り／bg 地／
  //         warn 警告（棒の負の値など）／onAccent 強調の塗りの上の字／done 完了の枠・線／shade 疑似 3D の側面と影を寄せる色
  const COLOR_ROLES = ['ink', 'gray', 'accent', 'white', 'bg', 'warn', 'onAccent', 'done', 'shade'];
  const REQUIRED_ROLES = ['ink', 'gray', 'accent', 'white'];
  const TECH = {
    name: 'tech',
    colors: { ink: '#0F1E3D', gray: '#B6C2D3', accent: '#7DD3FC', white: '#FFFFFF', bg: '#FFFFFF', warn: '#F97316',
      onAccent: '#0F1E3D', done: '#0F1E3D', shade: '#0F1E3D' },
    markOpacity: 1,
    depth: { on: true, size: 8, side: 0.5, shadow: 0.16 },
    font: '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", sans-serif',
    mono: '"SF Mono", Menlo, Consolas, "Hiragino Sans", monospace',
  };
  const HEX_RE = /^#([0-9a-fA-F]{6})$/;
  function hexToRgb(h) {
    const m = HEX_RE.exec(String(h || ''));
    if (!m) throw new Error(`テーマの色「${h}」は #rrggbb で書く`);
    return [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16));
  }
  // 足りない役は決まった役から補う（onAccent・done・shade は ink、bg は white、warn は tech の橙）
  function makeTheme(raw) {
    const t = raw || TECH;
    const c = { ...(t.colors || {}) };
    REQUIRED_ROLES.forEach(k => { if (!c[k]) throw new Error(`テーマ ${t.name || '?'} に colors.${k} が無い`); });
    const hex = { ...c, bg: c.bg || c.white, warn: c.warn || TECH.colors.warn, onAccent: c.onAccent || c.ink, done: c.done || c.ink, shade: c.shade || c.ink };
    const rgb = {};
    COLOR_ROLES.forEach(k => { rgb[k] = hexToRgb(hex[k]); });
    const d = t.depth || {};
    return {
      name: t.name || 'custom', hex, rgb,
      markOpacity: typeof t.markOpacity === 'number' ? t.markOpacity : 1,
      depth: { on: !!d.on, size: Number(d.size) || 0, side: typeof d.side === 'number' ? d.side : 0.5, shadow: typeof d.shadow === 'number' ? d.shadow : 0.2 },
      font: t.font || TECH.font, mono: t.mono || TECH.mono,
    };
  }
  const THEME = makeTheme(global.EXPLAINER && global.EXPLAINER.theme);

  // ---------------------------------------------------------------- 数と色
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, p) => a + (b - a) * p;
  // 状態の切り替え（0.25 秒など）に使うなめらかな曲線（ゆっくり始まり、ゆっくり止まる）
  const ease = p => { const q = clamp(p, 0, 1); return q * q * (3 - 2 * q); };
  // 動き（motion）のイージング。等速（linear）は用意しない（手本の動きは全部、慣性のある始まりと止まり）
  const EASES = {
    inOut: q => (q < 0.5 ? 4 * q * q * q : 1 - Math.pow(-2 * q + 2, 3) / 2),
    out: q => 1 - Math.pow(1 - q, 3),
    in: q => q * q * q,
    back: q => { const c1 = 1.4, c3 = c1 + 1; return 1 + c3 * Math.pow(q - 1, 3) + c1 * Math.pow(q - 1, 2); },
  };
  const easeBy = (name, p) => (EASES[name] || EASES.inOut)(clamp(p, 0, 1));
  const rgbOf = c => (Array.isArray(c) ? c : THEME.rgb[c]);
  const rgbStr = c => `rgb(${rgbOf(c).map(v => Math.round(v)).join(',')})`;
  const rgbaStr = (c, a) => `rgba(${rgbOf(c).map(v => Math.round(v)).join(',')},${clamp(a, 0, 1).toFixed(3)})`;
  function mixColor(a, b, p) { const A = rgbOf(a), B = rgbOf(b); return [0, 1, 2].map(i => lerp(A[i], B[i], p)); }
  // 白に寄せた色: [元の役, 白へ寄せる割合]。テーマの色から作るので dark・podcast でもその色に置き換わる（箱の塗り・字の色・線の色が使う）。
  // muted はテーマの gray が字には薄すぎ、水色とも明るさが同じなので、ink を白に寄せて読める灰にする（Git のツリーの main の段の色にも使う）
  // warnTint は帯（span）の「止まっていた時間」などの淡い警告の塗り（第 3 回）。
  // accentDeep は accent を ink へ寄せた濃い水色（3 つ目に寄せる先を書く）。ファネル・ピラミッドの 4・5 段を水色の系統の濃淡だけで
  // 並べるため（元の絵は淡い水色 → 水色 → 青 → 紺。間に灰〈muted〉を挟むと、使われていない段〈idle・dim〉と同じ見た目になる）
  const TINTS = { accentTint: ['accent', 0.7], grayTint: ['gray', 0.75], muted: ['ink', 0.45], warnTint: ['warn', 0.75], accentDeep: ['accent', 0.5, 'ink'] };
  // 色の名前を、テーマの役の名前のまま（役）か、白（か書いた色）に寄せた色の RGB（tint）にする
  const tintColor = name => (TINTS[name] ? mixColor(TINTS[name][0], TINTS[name][2] || 'white', TINTS[name][1]) : name);
  // 見た目の表（色の名前と数）を p で混ぜる。dash は半分で切り替える
  function mixLook(a, b, p) {
    const out = {};
    Object.keys(b).forEach(k => {
      const va = a[k], vb = b[k];
      if (k === 'dash') out[k] = p < 0.5 ? va : vb;
      else if (typeof vb === 'string' || Array.isArray(vb)) out[k] = mixColor(va, vb, p);
      else out[k] = lerp(va, vb, p);
    });
    return out;
  }
  // 塗りがどれだけ強調の色か（箱の塗り 0 〜 強調 1）。塗りの色を「白→強調」の向きに射影して測る（どのテーマでも使える）
  function accentOf(c) {
    const C = rgbOf(c), Wc = THEME.rgb.white, A = THEME.rgb.accent;
    const d = [0, 1, 2].map(i => A[i] - Wc[i]);
    const len = d.reduce((s, x) => s + x * x, 0) || 1;
    return clamp(d.reduce((s, x, i) => s + x * (C[i] - Wc[i]), 0) / len, 0, 1);
  }
  // テーマの色と書体を CSS の変数に入れる（engine.css は var(--ink) などで描く）
  function applyThemeCss(root) {
    const s = root.style;
    const cssName = k => `--${k.replace(/[A-Z]/g, m => `-${m.toLowerCase()}`)}`;
    COLOR_ROLES.forEach(k => s.setProperty(cssName(k), THEME.hex[k]));
    s.setProperty('--mark', rgbaStr('accent', THEME.markOpacity));
    s.setProperty('--shade-a', rgbaStr('shade', 0.3));
    s.setProperty('--font', THEME.font);
    s.setProperty('--mono', THEME.mono);
  }

  // ---------------------------------------------------------------- 字
  function textUnits(s) {
    let n = 0;
    for (const ch of String(s || '')) {
      const c = ch.codePointAt(0);
      n += (c <= 0x7e || (c >= 0xff61 && c <= 0xff9f)) ? 0.5 : 1;
    }
    return n;
  }
  // 等幅の字（テーマの mono）の幅の見積もり。SF Mono・Menlo の英数字は 0.6 字ほどあり、textUnits の 0.5 では足りない。
  // textUnits の値は変えない（今の箱の大きさと RAG の動画の見積もりが変わる）ので、等幅の字を書いた所だけこちらで数える
  const MONO_LATIN = 0.6;
  function monoUnits(s) {
    let n = 0;
    for (const ch of String(s || '')) {
      const c = ch.codePointAt(0);
      n += c <= 0x7e ? MONO_LATIN : (c >= 0xff61 && c <= 0xff9f) ? 0.5 : 1;
    }
    return n;
  }
  // 箱の行（lines）と、行と同じに名前で出し入れする aside（右に寄せた字。nodes.js が行と同じ作りで描く）。
  // states・motion・engine・build・figures が「行の名前」を数えるときに使う。aside の無い箱は n.lines そのもの（今までと同じ）
  function subLines(n) {
    const ls = n.lines || [];
    const a = n.aside;
    return a && typeof a.id === 'string' ? ls.concat([{ id: a.id, text: a.text, aside: true }]) : ls;
  }
  // 線の札の字の長さ（font: 'mono' の札は等幅で数える）
  const labelUnits = e => (e && e.font === 'mono' ? monoUnits(e.label) : textUnits(e && e.label));
  function svgIcon(inner, size) {
    const s = size ? ` width="${size}" height="${size}"` : '';
    return `<svg class="ico" viewBox="0 0 64 64"${s} aria-hidden="true">${inner}</svg>`;
  }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // 字の組み立て: mark の語にマーカー、✓ ✕ ⏸ を SVG に、{v} を数の入れ物（count が数を入れる）に置き換える
  function rich(text, mark, markClass) {
    let h = esc(text);
    if (mark) {
      const m = esc(mark), i = h.indexOf(m);
      if (i >= 0) h = `${h.slice(0, i)}<span class="${markClass || 'mk'}">${m}</span>${h.slice(i + m.length)}`;
    }
    return h.replace(/[✓✕⏸]/g, c => `<span class="gl">${svgIcon(GLYPH[c])}</span>`).replace(/\{v\}/g, '<span class="cv"></span>');
  }
  // 数の書き方（count・bar）。-0.00 は 0.00 にする
  function fmtNum(v, digits) {
    const s = Number(v).toFixed(clamp(digits | 0, 0, 6));
    return /^-0(\.0+)?$/.test(s) ? s.slice(1) : s;
  }
  const decimalsOf = v => { const m = /\.(\d+)$/.exec(String(v)); return m ? m[1].length : 0; };

  // ---------------------------------------------------------------- DOM の部品
  function el(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function svgEl(tag, attrs) {
    const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.entries(attrs || {}).forEach(([k, v]) => e.setAttribute(k, v));
    return e;
  }
  function place(e, x, y, w, h) {
    e.style.left = `${x}px`; e.style.top = `${y}px`;
    if (w != null) e.style.width = `${w}px`;
    if (h != null) e.style.height = `${h}px`;
  }
  const pt = v => (Array.isArray(v) ? { x: v[0], y: v[1] } : { x: v.x, y: v.y });
  // 点 (x, y) に、要素の大きさの tx・ty %（-50 で真ん中、-100 で右・下の端）を合わせて置く。寄せは px にして left・top に入れる
  // （translate(-50%) のような % の transform を止まった要素に残すと、Chrome が前のコマの描き方を引きずって縁の色が 1〜2/255 揺れる）
  function placeAnchored(e, x, y, tx, ty) { place(e, x + e.offsetWidth * (tx || 0) / 100, y + e.offsetHeight * (ty || 0) / 100); }

  // ---------------------------------------------------------------- 形（box の shape: 丸・ひし形・円柱・旗）
  // 丸は w×h に内接する楕円（w = h なら円）、ひし形は辺の真ん中を結ぶ四角、円柱は上下が楕円の筒（ふたの楕円の縦の半径は cylRy）、
  // 旗は右端がとがった五角形（Git のツリーのタグの札。とがりの深さは flagTip）。
  // 線の端（sidePoint）・中の字の余白（inspect の内側の四角）・線の横切り（inspect）・箱の見積もり（nodes.contentNeed）が使う
  const SHAPES = ['circle', 'diamond', 'cylinder', 'flag', 'trapezoid', 'trapezoid-down', 'open'];
  const cylRy = h => clamp(h * 0.12, 10, 22);
  // 左右が開いた長方形（open。DFD の保管所）: 上下 2 本の横線と、左の縦の仕切り。仕切りの左に head（id）、右に label（名前）。
  // 元の slidegen は保管所を「円柱にしない」と決めている（visual-common.mjs の openRect）。仕切りの左の幅は head の字から決める
  // （英数字の id〈D1〉は textUnits の 0.5 字より広いので、等幅の見積もり monoUnits で数える。字の大きさは label と同じ）
  const OPEN_HEAD = { pad: 16 };
  const openHeadW = n => (n && n.head ? Math.ceil(monoUnits(String(n.head)) * (n.size || 30) + OPEN_HEAD.pad * 2) : 0);
  // 台形（trapezoid＝上が狭い〈ピラミッドの段〉・trapezoid-down＝下が狭い〈ファネルの段〉）。斜めの辺の横のずれは片側 高さ×0.5
  // （元の slidegen のファネル・ピラミッドの段の傾き 約 0.53 に合わせた。同じ高さの段を積むと、斜めの辺が 1 本の線にそろう）
  const TRAP_K = 0.5;
  const trapSlant = h => h * TRAP_K;
  const isTrap = shape => shape === 'trapezoid' || shape === 'trapezoid-down';
  // 台形の縁の深さ: 左右の辺は狭い側ほど深い。狭い辺は、その辺の外（斜めの所）だけ深い。広い辺は 0
  function trapInset(r, side, pos) {
    const s = trapSlant(r.h), down = r.shape === 'trapezoid-down';
    if (side === 'l' || side === 'r') { const t = clamp((pos - r.y) / r.h, 0, 1); return s * (down ? t : 1 - t); }
    if (side !== (down ? 'b' : 't') || !s) return 0;
    const out = Math.max(r.x + s - pos, pos - (r.x + r.w - s), 0);
    return clamp(out / s, 0, 1) * r.h;
  }
  // 旗のとがりの深さ（高さ×0.35。元の slidegen の札の見た目の比。字はとがりの手前の四角に置く）
  const flagTip = h => h * 0.35;
  // 外の四角の辺から、形の縁までの深さ px（side の辺の上の pos の位置で。丸とひし形は真ん中で 0、端ほど深い）
  function shapeInset(r, side, pos) {
    const horiz = side === 'l' || side === 'r';
    const a = r.w / 2, b = r.h / 2, t = clamp(horiz ? (pos - (r.y + b)) / b : (pos - (r.x + a)) / a, -1, 1);
    if (r.shape === 'circle') return (horiz ? a : b) * (1 - Math.sqrt(1 - t * t));
    if (r.shape === 'diamond') return (horiz ? a : b) * Math.abs(t);
    if (r.shape === 'cylinder' && !horiz) return cylRy(r.h) * (1 - Math.sqrt(1 - t * t));
    if (r.shape === 'flag') return flagInset(r, side, pos);
    if (isTrap(r.shape)) return trapInset(r, side, pos);
    return 0;
  }
  // 旗: 右の辺は真ん中（とがりの先）で 0、上下の端でとがりの深さ。上下の辺は、とがりの斜めの所だけ深い。左の辺は 0
  function flagInset(r, side, pos) {
    const tip = flagTip(r.h), x1 = r.x + r.w;
    if (side === 'r') return tip * Math.abs(clamp((pos - (r.y + r.h / 2)) / (r.h / 2), -1, 1));
    if ((side === 't' || side === 'b') && pos > x1 - tip) return clamp((pos - (x1 - tip)) / tip, 0, 1) * r.h / 2;
    return 0;
  }
  // 字を置ける内側の四角（丸は 1/√2・ひし形は 1/2・円柱はふた〈楕円 2 つ分〉と底〈1 つ分〉を除く・旗はとがりを除く）。ry: 円柱のふたの半径（縮んだ箱は測った値を渡す）
  function innerRect(r, ry) {
    if (r.shape === 'circle') { const w = r.w / Math.SQRT2, h = r.h / Math.SQRT2; return { x: r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, w, h }; }
    if (r.shape === 'diamond') return { x: r.x + r.w / 4, y: r.y + r.h / 4, w: r.w / 2, h: r.h / 2 };
    if (r.shape === 'cylinder') { const q = ry == null ? cylRy(r.h) : ry; return { x: r.x, y: r.y + q * 2, w: r.w, h: r.h - q * 3 }; }
    if (r.shape === 'flag') return { x: r.x, y: r.y, w: r.w - flagTip(r.h), h: r.h };
    if (isTrap(r.shape)) { const s = trapSlant(r.h); return { x: r.x + s, y: r.y, w: r.w - s * 2, h: r.h }; }
    if (r.shape === 'open') { const hw = openHeadW(r); return { x: r.x + hw, y: r.y, w: r.w - hw, h: r.h }; } // 仕切りの右
    return { x: r.x, y: r.y, w: r.w, h: r.h };
  }
  function insideShape(r, x, y) {
    const dx = (x - (r.x + r.w / 2)) / (r.w / 2), dy = (y - (r.y + r.h / 2)) / (r.h / 2);
    if (r.shape === 'circle') return dx * dx + dy * dy < 1;
    if (r.shape === 'diamond') return Math.abs(dx) + Math.abs(dy) < 1;
    const inBox = x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h;
    if (r.shape === 'flag' && inBox) {
      const tip = flagTip(r.h), x1 = r.x + r.w;
      return x < x1 - tip || Math.abs(y - (r.y + r.h / 2)) < (x1 - x) / tip * r.h / 2;
    }
    if (isTrap(r.shape) && inBox) { const d = trapInset(r, 'l', y); return x > r.x + d && x < r.x + r.w - d; }
    return inBox;
  }

  // ---------------------------------------------------------------- 線の形
  const center = r => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
  function autoSide(r, p) {
    const c = center(r), dx = (p.x - c.x) / (r.w / 2), dy = (p.y - c.y) / (r.h / 2);
    return Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'r' : 'l') : (dy > 0 ? 'b' : 't');
  }
  // 形（shape）のある箱は、辺の上の点を形の縁まで内へ寄せてから gap を空ける（線が形の縁につながる）。
  // side 'c' は箱の真ん中（gap・shift は効かない）。線は箱の下の層に描くので、箱の縁から内側は隠れる（丸い点へ斜めに入る線に使う）
  function sidePoint(r, side, shift, along, gap) {
    if (side === 'c') return center(r);
    const c = center(r), g = gap == null ? GAP : gap;
    const pos = (along != null ? along : (side === 'l' || side === 'r' ? c.y : c.x)) + shift;
    const d = r.shape ? shapeInset(r, side, pos) : 0;
    if (side === 'l') return { x: r.x + d - g, y: pos };
    if (side === 'r') return { x: r.x + r.w - d + g, y: pos };
    if (side === 't') return { x: pos, y: r.y + d - g };
    return { x: pos, y: r.y + r.h - d + g };
  }
  const TAIL_SIDE = { left: 'l', right: 'r', top: 't', bottom: 'b' };
  // 吹き出しのしっぽの側につなぐ線は、しっぽの先から GAP 手前で止める（しっぽは辺の真ん中にある。端点がしっぽから離れていれば普通の GAP）
  function endGap(r, side, shift, along, gap) {
    if (gap != null) return gap;
    if (r.kind !== 'bubble' || TAIL_SIDE[r.tail || 'left'] !== side) return GAP;
    const c = center(r), horiz = side === 'l' || side === 'r';
    const pos = (along != null ? along : (horiz ? c.y : c.x)) + shift;
    return Math.abs(pos - (horiz ? c.y + 6 : c.x)) <= 22 ? GAP + TAIL : GAP;
  }
  // via があるとき、端点を via の点の高さ（上下の辺なら x）にそろえる。点が箱の辺の範囲の外なら、そろえない
  function alignToVia(r, side, p) {
    if (side === 'c') return null;
    if (side === 'l' || side === 'r') return p.y > r.y + 4 && p.y < r.y + r.h - 4 ? p.y : null;
    return p.x > r.x + 4 && p.x < r.x + r.w - 4 ? p.x : null;
  }
  // byId はノードの今の場所（move で動いたあとの x・y・w・h）。
  // curve を書いた線は弧（curveGeometry）、fromEnd・toEnd を書いた線は端の記号の形（endFrom・endTo）も返す。書かない線の形は今までと同じ
  function edgeGeometry(e, byId) {
    const via = (e.via || []).map(p => ({ x: p[0], y: p[1] }));
    const [pa, pb] = endPoints(e, byId[e.from], byId[e.to], via);
    if (isCurve(e) && !via.length) return curveGeometry(e, pa, pb);
    const pts = [pa, ...via, pb];
    const hasArrow = e.arrow !== 'none', both = e.arrow === 'both';
    // 線は矢印の三角の分だけ短くする（arrow: 'both' は始まりの側も）
    const end = arrowEnd(pts[pts.length - 2], pb), start = both ? arrowEnd(pts[1], pa) : null;
    const linePts = [start ? start.line : pa, ...pts.slice(1, -1), hasArrow ? end.line : pb];
    const geo = { pts: linePts, d: pathD(linePts), len: polyLen(linePts), arrow: hasArrow ? end.head : null, arrow2: start ? start.head : null };
    return withEnds(e, geo, pa, pts[1], pb, pts[pts.length - 2]);
  }
  // 線の両端の点（辺の上の点。via の高さにそろえる・重なる所の真ん中にそろえる・shift・gap・形の縁・'c' の真ん中）
  function endPoints(e, A, B, via) {
    const sa = e.fromSide || autoSide(A, via.length ? via[0] : center(B));
    const sb = e.toSide || autoSide(B, via.length ? via[via.length - 1] : center(A));
    let alongA = null, alongB = null;
    if (!via.length && !e.fromShift && !e.toShift) {
      const horiz = (sa === 'r' && sb === 'l') || (sa === 'l' && sb === 'r');
      const vert = (sa === 'b' && sb === 't') || (sa === 't' && sb === 'b');
      if (horiz) {
        const lo = Math.max(A.y, B.y), hi = Math.min(A.y + A.h, B.y + B.h);
        if (hi - lo > 20) { alongA = (lo + hi) / 2; alongB = alongA; }
      } else if (vert) {
        const lo = Math.max(A.x, B.x), hi = Math.min(A.x + A.w, B.x + B.w);
        if (hi - lo > 20) { alongA = (lo + hi) / 2; alongB = alongA; }
      }
    }
    if (via.length) {
      if (!e.fromShift) alongA = alignToVia(A, sa, via[0]);
      if (!e.toShift) alongB = alignToVia(B, sb, via[via.length - 1]);
    }
    const fa = e.fromShift || 0, fb = e.toShift || 0;
    const pa = sidePoint(A, sa, fa, alongA, endGap(A, sa, fa, alongA, e.fromGap));
    const pb = sidePoint(B, sb, fb, alongB, endGap(B, sb, fb, alongB, e.toGap));
    return [pa, pb];
  }

  // ---------------------------------------------------------------- 弧（curve）
  // 2 点を結ぶ 2 次ベジェを CURVE_SEGS 区間の折れ線にして pts にする（pointAt・partialPts・packet・grow・横切りの検査が、そのまま効く）。
  // curve は弧の頂点と弦の真ん中のへだたり px（2 次ベジェの頂点は制御点の半分の高さなので、制御点は 2 倍の所）。
  // 正は進む向きの左（左→右の線なら上、右→左の線なら下）にふくらむ（状態遷移図の往復を、行きは上・帰りは下の弧にする）
  const CURVE_SEGS = 24;
  const isCurve = e => typeof e.curve === 'number' && Number.isFinite(e.curve);
  function curveGeometry(e, pa, pb) {
    const L = Math.hypot(pb.x - pa.x, pb.y - pa.y) || 1;
    const n = { x: (pb.y - pa.y) / L, y: -(pb.x - pa.x) / L }; // 進む向きの左（画面は y が下向き）
    const c = { x: (pa.x + pb.x) / 2 + n.x * 2 * e.curve, y: (pa.y + pb.y) / 2 + n.y * 2 * e.curve };
    const raw = [];
    for (let i = 0; i <= CURVE_SEGS; i++) {
      const t = i / CURVE_SEGS, u = 1 - t;
      raw.push({ x: u * u * pa.x + 2 * u * t * c.x + t * t * pb.x, y: u * u * pa.y + 2 * u * t * c.y + t * t * pb.y });
    }
    const hasArrow = e.arrow !== 'none', both = e.arrow === 'both', cut = ARROW_L - 4;
    // 矢印は弧の終わりの向き（端の接線は制御点から端へ）。線は弧に沿って、矢印の三角の分だけ短くする
    let pts = hasArrow ? trimEnd(raw, cut) : raw;
    if (both) pts = trimEnd(pts.slice().reverse(), cut).reverse();
    const geo = { pts, d: pathD(pts), len: polyLen(pts), arrow: hasArrow ? arrowEnd(c, pb).head : null, arrow2: both ? arrowEnd(c, pa).head : null };
    return withEnds(e, geo, pa, c, pb, c);
  }
  // 折れ線の終わりから cut px の長さを除く（弧の矢印の分。短い区間が続いても、線が戻らない）
  function trimEnd(pts, cut) {
    let left = cut;
    for (let i = pts.length - 1; i > 0; i--) {
      const a = pts[i - 1], b = pts[i], l = Math.hypot(b.x - a.x, b.y - a.y);
      if (l >= left) { const k = l ? (l - left) / l : 0; return pts.slice(0, i).concat([{ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }]); }
      left -= l;
    }
    return [pts[0], pts[0]];
  }

  // ---------------------------------------------------------------- 線の端の記号（fromEnd・toEnd。ER 図の数）
  // one＝端から 16px の所に、線を横切る長さ 28px の短い線（1）。many＝端から 28px の 1 点から、真ん中と ±16px の 3 本に開いて端に着く（カラスの足・多）
  const END_MARKS = ['one', 'many'];
  const MARK = { oneAt: 16, oneLen: 28, manyAt: 28, spread: 16 };
  // P は線の端、from は端の手前の点（端へ向かう向きを決める。弧は制御点）
  function endMarkD(kind, P, from) {
    const l = Math.hypot(P.x - from.x, P.y - from.y) || 1, d = { x: (P.x - from.x) / l, y: (P.y - from.y) / l }, n = { x: -d.y, y: d.x };
    const at = (k, s) => ({ x: P.x - d.x * k + n.x * s, y: P.y - d.y * k + n.y * s });
    if (kind === 'one') return pathD([at(MARK.oneAt, MARK.oneLen / 2), at(MARK.oneAt, -MARK.oneLen / 2)]);
    const apex = at(MARK.manyAt, 0);
    return [MARK.spread, 0, -MARK.spread].map(s => pathD([apex, at(0, s)])).join('');
  }
  function withEnds(e, geo, pa, fromA, pb, fromB) {
    return {
      ...geo,
      ...(END_MARKS.includes(e.fromEnd) ? { endFrom: endMarkD(e.fromEnd, pa, fromA) } : {}),
      ...(END_MARKS.includes(e.toEnd) ? { endTo: endMarkD(e.toEnd, pb, fromB) } : {}),
    };
  }
  // from から tip へ向かう線の先の矢印（三角の頂点の文字列 head と、線を止める点 line）
  function arrowEnd(from, tip) {
    const dl = Math.hypot(tip.x - from.x, tip.y - from.y) || 1;
    const dir = { x: (tip.x - from.x) / dl, y: (tip.y - from.y) / dl };
    const nx = -dir.y, ny = dir.x, bx = tip.x - dir.x * ARROW_L, by = tip.y - dir.y * ARROW_L;
    return {
      head: `${tip.x},${tip.y} ${bx + nx * ARROW_W},${by + ny * ARROW_W} ${bx - nx * ARROW_W},${by - ny * ARROW_W}`,
      line: { x: tip.x - dir.x * (ARROW_L - 4), y: tip.y - dir.y * (ARROW_L - 4) },
    };
  }
  const pathD = pts => pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('');
  function polyLen(pts) {
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    return len;
  }
  // 折れ線の始まりから f（0〜1）の長さまで（点線の線を伸ばすときに、形を途中で切って描く）
  function partialPts(pts, f) {
    if (f >= 1) return pts;
    let goal = polyLen(pts) * Math.max(0, f);
    const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], l = Math.hypot(b.x - a.x, b.y - a.y);
      if (goal <= l) { const k = l ? goal / l : 0; out.push({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }); return out; }
      out.push(b);
      goal -= l;
    }
    return out;
  }
  function pointAt(pts, f) {
    let total = 0;
    const segs = [];
    for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); segs.push(l); total += l; }
    let goal = total * f;
    for (let i = 0; i < segs.length; i++) {
      if (goal <= segs[i] || i === segs.length - 1) {
        const a = pts[i], b = pts[i + 1], k = segs[i] ? Math.min(1, goal / segs[i]) : 0;
        return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, dx: b.x - a.x, dy: b.y - a.y };
      }
      goal -= segs[i];
    }
    return { x: pts[0].x, y: pts[0].y, dx: 1, dy: 0 };
  }

  // バッジを置く場所: [x, y, translateX%, translateY%]（ノードの矩形 r の pos の側・線の上の at の位置）
  function anchorNode(r, pos) {
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2, g = 12;
    switch (pos) {
      case 'bottom': return [cx, r.y + r.h + g, -50, 0];
      case 'left': return [r.x - g, cy, -100, -50];
      case 'right': return [r.x + r.w + g, cy, 0, -50];
      case 'tr': return [r.x + r.w - 14, r.y, -100, -50];
      case 'tl': return [r.x + 14, r.y, 0, -50];
      case 'br': return [r.x + r.w - 14, r.y + r.h, -100, -50];
      case 'bl': return [r.x + 14, r.y + r.h, 0, -50];
      case 'center': return [cx, cy, -50, -50];
      case 'right-in': return [r.x + r.w - 24, cy, -100, -50];
      case 'left-in': return [r.x + 24, cy, 0, -50];
      default: return [cx, r.y - g, -50, -100];
    }
  }
  function anchorEdge(geo, pos, at) {
    const p = pointAt(geo.pts, at == null ? 0.5 : at);
    const side = pos || (Math.abs(p.dx) >= Math.abs(p.dy) ? 'above' : 'right');
    switch (side) {
      case 'below': return [p.x, p.y + 14, -50, 0];
      case 'left': return [p.x - 16, p.y, -100, -50];
      case 'right': return [p.x + 16, p.y, 0, -50];
      case 'on': return [p.x, p.y, -50, -50];
      default: return [p.x, p.y - 14, -50, -100];
    }
  }

  // ---------------------------------------------------------------- 線の札の置き場所（labelPos・labelSeg）
  // 'on'（既定）は今の白い丸札を線の真ん中に乗せる（anchorEdge(geo, 'on', 0.5) と同じ場所）。above・below・left・right は枠の無い字を、
  // 線から off px 離して置く（packet の高さの半分 22＋4。札の所を packet が通っても字にかからないので、札の所で packet を消さない）。
  // バッジの置き場所 anchorEdge は変えない（札とは別の関数）。SIDE_LABEL は横の札の大きさの見積もり（engine.css の .elabel.side と同じ）。
  // 横の札の字は 24px（スキルの決まり「ステージの中の字は 24px 以上」。21px では足りなかった）。線に乗る丸札 ON_LABEL（.elabel）は 21px のまま
  // （RAG の動画の札。変えると動画の見た目が変わる）
  const SIDE_LABEL = { size: 24, pad: 8, h: 32, off: 26 };
  const ON_LABEL = { size: 21, pad: 32, h: 38 };
  // trace の札（packet。engine.css の .pkt）: 字 24px・高さ 44px・左右の余白と縁 36px・アイコンと字のあいだ 8px
  const PACKET = { size: 24, h: 44, pad: 36, gap: 8 };
  // 札の大きさ（labelSize を書いた札は、高さを字と同じ比で大きくする。横の札の線からの離れは「packet の高さの半分＋4」で、
  // 図を大きくすると packet も同じ比で大きくなるので、離れも同じ比で）。書かない札は SIDE_LABEL・ON_LABEL のまま
  function labelDims(e) {
    const side = isSideLabel(e), B = side ? SIDE_LABEL : ON_LABEL;
    const size = e && typeof e.labelSize === 'number' && e.labelSize > 0 ? e.labelSize : B.size, k = size / B.size;
    // 高さと離れは整数の px に丸める（端数のある札は、撮るたびに描き方が変わることがある。figsize.js の座標と同じ）
    return { size, pad: B.pad, h: Math.round(B.h * k), off: side ? Math.round((PACKET.h / 2) * k + (SIDE_LABEL.off - PACKET.h / 2)) : 0 };
  }
  // packet の札の大きさ（size を書いた札は字と同じ比で高さ・アイコンの分を大きくする。左右の余白と縁は変えない）
  function packetDims(size) {
    const s = typeof size === 'number' && size > 0 ? size : PACKET.size;
    return { size: s, h: Math.round(PACKET.h * s / PACKET.size), pad: PACKET.pad, iconW: s + PACKET.gap };
  }
  const LABEL_RISE = 0.15; // 横の札は、伸びの進みが札の場所を越えてから、この進みのあいだに 0→1
  const isSideLabel = e => !!(e && e.labelPos) && e.labelPos !== 'on';
  const isOnLabel = e => !!(e && e.label) && !isSideLabel(e);
  // 札を置く線の上の点と、線の始まりからの長さの割合 at。labelSeg は区間の番号（0 から。負は後ろから、−1＝最後）で、その区間の真ん中
  function labelPoint(geo, e) {
    const pts = geo.pts;
    if (e.labelSeg == null) { const p = pointAt(pts, 0.5); return { x: p.x, y: p.y, at: 0.5 }; }
    const n = pts.length - 1, i = clamp(e.labelSeg < 0 ? n + e.labelSeg : e.labelSeg, 0, n - 1);
    const a = pts[i], b = pts[i + 1], total = polyLen(pts) || 1;
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, at: (polyLen(pts.slice(0, i + 1)) + Math.hypot(b.x - a.x, b.y - a.y) / 2) / total };
  }
  // 札の置き場所 { x, y, tx, ty, at }（placeAnchored に渡す点と寄せ %、と線の上の割合）
  function labelPlace(geo, e) {
    const p = labelPoint(geo, e), d = labelDims(e).off;
    switch (e.labelPos || 'on') {
      case 'above': return { x: p.x, y: p.y - d, tx: -50, ty: -100, at: p.at };
      case 'below': return { x: p.x, y: p.y + d, tx: -50, ty: 0, at: p.at };
      case 'left': return { x: p.x - d, y: p.y, tx: -100, ty: -50, at: p.at };
      case 'right': return { x: p.x + d, y: p.y, tx: 0, ty: -50, at: p.at };
      default: return { x: p.x, y: p.y, tx: -50, ty: -50, at: p.at };
    }
  }
  // 札の四角（size は { w, h }。描いた大きさか見積もり）。build の札の見張り・tests/helpers の edgeGeometries・型のテストが使う
  function labelBox(geo, e, size) {
    const P = labelPlace(geo, e);
    return { x: P.x + size.w * P.tx / 100, y: P.y + size.h * P.ty / 100, w: size.w, h: size.h };
  }
  // 横の札の出かた（draw は伸びの進み 0〜1）。線の終わり近くの札も、伸びきるまでに出きる
  const labelIn = (draw, at) => clamp((draw - Math.min(at, 1 - LABEL_RISE)) / LABEL_RISE, 0, 1);

  global.EP = global.EP || {};
  global.EP.lib = {
    W, H, GAP, ARROW_L, ARROW_W, TAIL, ICONS, GLYPH, THEME, COLOR_ROLES, REQUIRED_ROLES, makeTheme, hexToRgb,
    clamp, lerp, ease, EASES, easeBy, rgbOf, rgbStr, rgbaStr, mixColor, TINTS, tintColor, mixLook, accentOf, applyThemeCss,
    textUnits, monoUnits, labelUnits, subLines, svgIcon, esc, rich, fmtNum, decimalsOf, el, svgEl, place, placeAnchored, pt,
    center, edgeGeometry, pointAt, anchorNode, anchorEdge, pathD, partialPts, polyLen, END_MARKS, CURVE_SEGS,
    SIDE_LABEL, ON_LABEL, PACKET, labelDims, packetDims, isSideLabel, isOnLabel, labelPlace, labelBox, labelIn,
    SHAPES, cylRy, flagTip, shapeInset, innerRect, insideShape, trapSlant, isTrap, OPEN_HEAD, openHeadW,
  };
})(typeof window !== 'undefined' ? window : globalThis);
