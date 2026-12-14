// 見本: v2 の動きの部品を全部使う場面。前半＝ベクトルの近さ（矢印・弧・cos の count・棒・行の入れ替え・矢印が振れる move・ripple）、
// 後半＝RAG の流れ（doc の行の reorder・かたまりの pop と move・線の grow と packet・答えの type）。
// 数は辻褄を合わせてある: 質問 30 度、候補 55 度（cos 25 度 = 0.91）・115 度（cos 85 度 = 0.09）・190 度（cos 160 度 = -0.94）

const O = { x: 430, y: 560 };   // 原点（地図の上の座標）
const R = 230;                  // 矢印の長さ（長さをそろえて、向きだけで比べる）
const at = deg => ({ x: Math.round(O.x + R * Math.cos(deg * Math.PI / 180)), y: Math.round(O.y - R * Math.sin(deg * Math.PI / 180)) });
const A = at(30), B = at(55), C = at(115), D = at(190);
const DOT = 30;
const dot = (id, p) => ({ id, kind: 'box', x: p.x - DOT / 2, y: p.y - DOT / 2, w: DOT, h: DOT, label: '' });
const word = (id, x, y, w, label, align) => ({ id, kind: 'text', x, y, w, h: 34, label, size: 26, weight: 800, align: align || 'left' });
const bar = (id, y, label, value) => ({ id, kind: 'bar', x: 1240, y, w: 600, h: 64, label, value, digits: 2, labelW: 210 });
const PART_A = ['map', 'o', 'oT', 'pa', 'pb', 'pc', 'pd', 'la', 'lb', 'lc', 'ld', 'vq', 'vc', 'ang', 'qchip', 'cchip', 'calc', 'bh', 'bS', 'bD', 'bB'];

SCENES.push({
  no: 1,
  title: '動きの部品：近さを測って渡す',
  mark: '動きの部品',
  subtitle: '矢印・弧・数・棒・並べ替え・移動・波紋・札・タイプ',
  nodes: [
    // ---- 前半: 地図（左）・今の 1 件の計算（中）・一覧（右）
    { id: 'map', kind: 'frame', x: 100, y: 270, w: 760, h: 560, label: '地図（2 次元に縮めた絵）' },
    { id: 'o', kind: 'box', x: O.x - 8, y: O.y - 8, w: 16, h: 16, label: '' },
    word('oT', O.x + 14, O.y + 10, 64, '原点'),
    dot('pa', A), dot('pb', B), dot('pc', C), dot('pd', D),
    word('la', A.x + 35, A.y - 17, 190, 'アラートを送る'),
    word('lb', B.x + 35, B.y - 17, 140, '通知を出す'),
    word('lc', C.x + 25, C.y - 17, 190, 'シフトの希望休'),
    word('ld', D.x - 40, D.y + 25, 170, '請求書を作る'),
    { id: 'vq', kind: 'arrow', from: 'o', to: 'pa' },
    { id: 'vc', kind: 'arrow', from: 'o', to: 'pb' },
    { id: 'ang', kind: 'arc', between: ['vq', 'vc'], r: 78, label: 'θ' },
    { id: 'qchip', kind: 'box', x: 900, y: 290, w: 300, h: 80, label: 'アラートを送る', size: 28, tag: '質問' },
    { id: 'cchip', kind: 'box', x: 900, y: 420, w: 300, h: 80, label: '通知を出す', size: 28, tag: '候補' },
    { id: 'calc', kind: 'box', x: 900, y: 550, w: 300, h: 110, label: 'cos = {v}', size: 32, value: 0, digits: 2 },
    { id: 'bh', kind: 'text', x: 1240, y: 262, w: 600, h: 36, label: 'cos の一覧（1 に近いほど同じ向き）', size: 26, weight: 800, align: 'left' },
    bar('bS', 310, 'シフトの希望休', 0.09),
    bar('bD', 394, '請求書を作る', -0.94),
    bar('bB', 478, '通知を出す', 0.91),

    // ---- 後半: リランク（左上）・取り出したかたまり（中）・渡す文面（下）・AI と答え（右）
    {
      id: 'rank', kind: 'doc', x: 100, y: 290, w: 560, h: 300, label: '候補（リランクで並べ直す）', icon: 'para', lineSize: 28, hidden: true,
      lines: [
        { id: 'r1', text: 'アラートの設計の話' },
        { id: 'r2', text: 'しきい値が多い節' },
        { id: 'r3', text: '通知の一覧' },
        { id: 'r4', text: 'アカウントの編集画面' },
      ],
    },
    { id: 'k1', kind: 'box', x: 720, y: 300, w: 340, h: 70, label: '[4] 編集画面の節', size: 26 },
    { id: 'k2', kind: 'box', x: 720, y: 390, w: 340, h: 70, label: '[1] 設計の話', size: 26 },
    { id: 'k3', kind: 'box', x: 720, y: 480, w: 340, h: 70, label: '[2] しきい値の節', size: 26 },
    { id: 'ctx', kind: 'panel', x: 100, y: 640, w: 1000, h: 220, tag: '渡す文面', label: '質問 ＋ 上位 3 件', hidden: true },
    { id: 'ai', kind: 'ai', x: 1240, y: 690, w: 300, h: 120, layout: 'row', label: 'AI', size: 34, hidden: true },
    { id: 'ans', kind: 'bubble', tail: 'bottom', x: 1180, y: 300, w: 660, h: 290, label: 'アカウントの編集画面で、\nアカウントごとに\n1〜100％で変えられます', size: 34, hidden: true },
  ],
  edges: [
    { id: 'e2', from: 'ctx', to: 'ai', hidden: true },
  ],
  steps: [
    { caption: 'ベクトルの近さを例に、動きの部品を順に見ます' },
    {
      caption: '質問の文を、原点から伸びる 1 本の矢印にします',
      set: { map: 'done', o: 'done', qchip: 'active', pa: 'active', vq: 'active' },
      motion: [
        { do: 'grow', on: 'vq', dur: 0.9 },
        { do: 'ripple', on: 'pa', at: 0.8 },
      ],
      status: { text: '質問 ＝ 矢印', tone: 'light' },
    },
    {
      caption: '候補の矢印を伸ばし、2 本の角度から cos を計算して、\n一覧に棒で書きます',
      set: { qchip: 'done', pb: 'active', vc: 'next', ang: 'active', cchip: 'active', calc: 'active', bB: 'active' },
      motion: [
        { do: 'grow', on: 'vc', dur: 0.9 },
        { do: 'grow', on: 'ang', at: 0.9, dur: 0.7 },
        { do: 'count', on: 'calc', to: 0.91, at: 1.4 },
        { do: 'grow', on: 'bB', at: 2.0 },
      ],
      badges: [{ on: 'calc', text: '1 に近い ＝ 同じ向き', tone: 'lime', pos: 'bottom' }],
      status: { text: 'cos ＝ 0.91', tone: 'lime' },
    },
    {
      caption: '候補を替えると矢印が振れ、角度と cos が変わります。\n0.09 は、ほぼ直角です',
      set: { pb: 'done', pc: 'active', bB: 'done', bS: 'active' },
      label: { cchip: 'シフトの希望休' },
      motion: [
        { do: 'move', on: 'vc', toId: 'pc', dur: 1.0 },
        { do: 'count', on: 'calc', to: 0.09, at: 0.6 },
        { do: 'grow', on: 'bS', at: 1.2 },
      ],
      status: { text: 'cos ＝ 0.09', tone: 'light' },
    },
    {
      caption: '逆向きの候補は cos がマイナス。\n棒は左へ、警告の色で伸びます',
      set: { pc: 'done', pd: 'active', bS: 'done', bD: 'active' },
      label: { cchip: '請求書を作る' },
      motion: [
        { do: 'move', on: 'vc', toId: 'pd', dur: 1.1 },
        { do: 'count', on: 'calc', to: -0.94, at: 0.7 },
        { do: 'grow', on: 'bD', at: 1.3 },
      ],
      status: { text: 'cos ＝ -0.94', tone: 'light' },
    },
    {
      caption: '測り終えたら、一覧を cos の高い順に並べ替えます',
      set: { pd: 'done', bD: 'done', bB: 'active', calc: 'done', cchip: 'done', ang: 'done' },
      motion: [
        { do: 'grow', on: 'vc', to: 0, dur: 0.6 },
        { do: 'grow', on: 'ang', to: 0, dur: 0.5 },
        { do: 'reorder', order: ['bB', 'bS', 'bD'], at: 0.5, dur: 0.9 },
        { do: 'ripple', on: 'bB', at: 1.4 },
      ],
      status: { text: '近い順', tone: 'lime' },
    },
    {
      caption: 'リランクでは、4 位にいた節が 1 位に上がります。\n上の 3 件を取り出します',
      set: Object.assign(Object.fromEntries(PART_A.map(id => [id, 'hide'])), { rank: 'active', r4: 'active', k1: 'active', k2: 'active', k3: 'active' }),
      delay: { r4: 1.5, k1: 2.3, k2: 2.45, k3: 2.6 },
      motion: [
        { do: 'reorder', on: 'rank', order: ['r4', 'r1', 'r2', 'r3'], at: 0.5, dur: 1.0 },
        { do: 'ripple', on: 'r4', at: 1.5, size: 40 },
        { do: 'pop', on: 'k1', at: 2.3 },
        { do: 'pop', on: 'k2', at: 2.45 },
        { do: 'pop', on: 'k3', at: 2.6 },
      ],
      badges: [{ on: 'r4', text: '4 位 → 1 位', tone: 'lime', pos: 'right' }],
      status: { text: 'リランク', tone: 'lime' },
    },
    {
      caption: '取り出したかたまりを渡す文面にまとめ、\nAI が答えを 1 字ずつ書きます',
      set: { rank: 'done', r4: 'done', ctx: 'active', k1: 'done', k2: 'done', k3: 'done', ai: 'active', ans: 'active' },
      delay: { ctx: 0.2, ai: 1.4, ans: 2.6 },
      motion: [
        { do: 'move', on: 'k1', to: { x: 130, y: 745 }, scale: 0.9, curve: 60, dur: 1.0 },
        { do: 'move', on: 'k2', to: { x: 450, y: 745 }, scale: 0.9, curve: 60, at: 0.15, dur: 1.0 },
        { do: 'move', on: 'k3', to: { x: 770, y: 745 }, scale: 0.9, curve: 60, at: 0.3, dur: 1.0 },
        { do: 'grow', on: 'e2', at: 1.4, dur: 0.6 },
        { do: 'packet', on: 'e2', text: '文面', icon: 'doc', at: 1.7, dur: 1.0 },
        { do: 'type', on: 'ans', at: 2.8, cps: 14 },
      ],
      status: { text: '生成', tone: 'lime' },
    },
  ],
});
