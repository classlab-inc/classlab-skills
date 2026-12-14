// 場面 02 ベクトルとは。前半＝3 つの文 → 埋め込みのモデル → 1024 個の数、後半＝2 次元の地図（原点からの矢印）で
// 向きの近さ（コサイン類似度）を数で計算して見せる。手本は algomaster の Embeddings Vector Space（地図・矢印・cos・近い順の一覧）
// 数は辻褄を合わせてある: A=[0.80,0.60]・B=[0.71,0.70]・C=[-0.20,0.98]。A・B＝0.568＋0.420＝0.988→0.99、A・C＝-0.16＋0.588＝0.428→0.43
// 地図の矢印は長さをそろえ（portal は長さを 1 にそろえる）、向きは数のとおり（A 36.9 度・B 44.6 度・C 101.5 度、半径 340）

const O = { x: 400, y: 760 };            // 原点（地図の上の座標）
const tip = deg => ({ x: Math.round(O.x + 440 * Math.cos(deg * Math.PI / 180)), y: Math.round(O.y - 440 * Math.sin(deg * Math.PI / 180)) });
const A = tip(36.9), B = tip(44.6), C = tip(101.5);
const DOT = 34;
const dot = (id, p) => ({ id, kind: 'box', x: p.x - DOT / 2, y: p.y - DOT / 2, w: DOT, h: DOT, label: '', hidden: true });

SCENES.push({
  no: 2,
  title: 'ベクトルとは：意味を矢印にする',
  mark: '意味を矢印',
  subtitle: '近さは、矢印の向きで測る',
  nodes: [
    // ---- 前半: 文 → モデル → 数
    { id: 't1', kind: 'box', x: 100, y: 300, w: 420, h: 100, label: 'アラートを送る', size: 30 },
    { id: 't2', kind: 'box', x: 100, y: 430, w: 420, h: 100, label: '通知を出す', size: 30 },
    { id: 't3', kind: 'box', x: 100, y: 560, w: 420, h: 100, label: 'シフトの希望休を出す', size: 30 },
    { id: 'model', kind: 'ai', x: 640, y: 400, w: 340, h: 160, label: 'モデル（bge-m3）', sub: '文を読んで数にする', size: 28 },
    {
      id: 'vec', kind: 'doc', x: 1080, y: 300, w: 760, h: 360, label: 'ベクトル（1 文が 1024 個の数）', icon: 'para', lineSize: 26,
      lines: [
        { id: 'v1', text: 'アラートを送る　［ 0.80,  0.60,  0.02, … ］' },
        { id: 'v2', text: '通知を出す　　　［ 0.71,  0.70,  0.05, … ］' },
        { id: 'v3', text: 'シフトの希望休　［ -0.20,  0.98, -0.31, … ］' },
      ],
    },

    // ---- 後半: 地図（2 次元に縮めたもの）
    { id: 'map', kind: 'frame', x: 100, y: 270, w: 920, h: 520, label: '地図（2 次元に縮めた絵）', hidden: true },
    { id: 'o', kind: 'box', x: O.x - 10, y: O.y - 10, w: 20, h: 20, label: '', hidden: true },
    { id: 'oT', kind: 'text', x: O.x - 110, y: O.y - 17, w: 90, h: 34, label: '原点', size: 24, weight: 600, hidden: true },
    dot('pa', A), dot('pb', B), dot('pc', C),
    { id: 'la', kind: 'text', x: A.x + 28, y: A.y - 18, w: 220, h: 36, label: 'アラートを送る', size: 28, weight: 800, align: 'left', hidden: true },
    { id: 'lb', kind: 'text', x: B.x - 240, y: B.y - 40, w: 210, h: 36, label: '通知を出す', size: 28, weight: 800, align: 'right', hidden: true },
    { id: 'lc', kind: 'text', x: C.x + 28, y: C.y - 18, w: 230, h: 36, label: 'シフトの希望休', size: 28, weight: 800, align: 'left', hidden: true },
    {
      id: 'cmp', kind: 'doc', x: 1060, y: 270, w: 780, h: 250, label: '2 本の矢印の近さ（cos）', icon: 'search', lineSize: 26, hidden: true,
      lines: [
        { id: 'k1', text: 'アラートを送る　［ 0.80, 0.60 ］' },
        { id: 'k2', text: '通知を出す　　　［ 0.71, 0.70 ］' },
        { id: 'k3', text: '0.80×0.71 ＋ 0.60×0.70 ＝ 0.99' },
      ],
    },
    {
      id: 'rank', kind: 'doc', x: 1060, y: 550, w: 780, h: 230, label: '「アラートを送る」から見た近い順', icon: 'para', lineSize: 26, hidden: true,
      lines: [
        { id: 'r1', text: '通知を出す　　　0.99（ほぼ同じ向き）' },
        { id: 'r2', text: 'シフトの希望休　0.43（向きが違う）' },
      ],
    },
  ],
  edges: [
    { id: 'f1', from: 't1', to: 'model', fromSide: 'r', toSide: 'l', toShift: -50 },
    { id: 'f2', from: 't2', to: 'model' },
    { id: 'f3', from: 't3', to: 'model', fromSide: 'r', toSide: 'l', toShift: 50 },
    { id: 'f4', from: 'model', to: 'vec' },
    { id: 'ea', from: 'o', to: 'pa', hidden: true, fromGap: 2, toGap: 2 },
    { id: 'eb', from: 'o', to: 'pb', hidden: true, fromGap: 2, toGap: 2 },
    { id: 'ec', from: 'o', to: 'pc', hidden: true, fromGap: 2, toGap: 2 },
  ],
  steps: [
    { caption: 'ベクトルとは何かを、3 つの文で見ていきます' },
    {
      caption: '3 つの文を、埋め込みのモデルに読ませます。\nportal では bge-m3 というモデルです',
      set: { t1: 'done', t2: 'done', t3: 'done', f1: 'active', f2: 'active', f3: 'active', model: 'active' },
      status: { text: '埋め込み', tone: 'light' },
    },
    {
      caption: 'すると、1 つの文が 1024 個の数の並びになります。\nこれがベクトルです（数字は例）',
      dur: 7,
      set: { f1: 'done', f2: 'done', f3: 'done', model: 'done', f4: 'active', vec: 'active' },
      status: { text: '1 文 ＝ 1024 個の数', tone: 'lime' },
    },
    {
      caption: '1024 個は描けないので、2 つに縮めて地図にします。\n1 つの文は、原点からの 1 本の矢印です',
      dur: 7.5,
      set: {
        t1: 'hide', t2: 'hide', t3: 'hide', model: 'hide', vec: 'hide', f1: 'hide', f2: 'hide', f3: 'hide', f4: 'hide',
        map: 'done', o: 'done', oT: 'show', pa: 'done', pb: 'done', pc: 'done', la: 'show', lb: 'show', lc: 'show',
        ea: 'done', eb: 'done', ec: 'done',
      },
      status: { text: '1 文 ＝ 1 本の矢印', tone: 'light' },
    },
    {
      caption: '「アラートを送る」と「通知を出す」は、\n言葉は違うのに、矢印がほぼ同じ向きです',
      dur: 7,
      set: { pa: 'active', pb: 'active', ea: 'active', eb: 'active', pc: 'dim', ec: 'dim', lc: 'dim' },
      badges: [{ on: 'map', text: '意味が近い → 向きが近い', tone: 'lime', pos: 'bottom' }],
      status: { text: '向きが近い', tone: 'lime' },
    },
    {
      caption: 'モデルは、意味の近い文どうしが同じ向きになるように、\nたくさんの文の組で学習してあります',
      dur: 7.5,
      badges: [{ on: 'map', text: '意味が近い → 向きが近い', tone: 'lime', pos: 'bottom' }],
      status: { text: '学習のしかた', tone: 'light' },
    },
    {
      caption: '近さは、2 本の矢印の向きで測ります。\n数を掛けて足すと 0.99。1 に近いほど同じ向きです',
      dur: 8,
      set: { cmp: 'active', k1: 'done', k2: 'done', k3: 'active' },
      status: { text: 'cos ＝ 0.99', tone: 'lime' },
    },
    {
      caption: 'これをコサイン類似度と呼びます。portal は矢印の長さを\n1 にそろえているので、掛けて足すだけで近さになります',
      dur: 8.5,
      set: { cmp: 'done', k3: 'active' },
      badges: [{ on: 'cmp', text: '長さ 1 なら 掛けて足すだけ', tone: 'dark', pos: 'bottom' }],
      status: { text: 'コサイン類似度', tone: 'dark' },
    },
    {
      caption: 'シフトの話は向きが違うので 0.43。\n遠いと判定されます',
      set: { pa: 'active', pc: 'active', ec: 'active', lc: 'show', pb: 'done', eb: 'done', rank: 'active', r1: 'done', r2: 'active', k3: 'done' },
      status: { text: 'cos ＝ 0.43', tone: 'light' },
    },
    {
      caption: '言葉が一致しなくても、意味が近ければ見つかる。\nこれがベクトル検索の強みです',
      dur: 7.5,
      set: { rank: 'done', r2: 'done', pc: 'done', ec: 'done', pa: 'done', ea: 'done' },
      status: { text: 'ベクトル検索', tone: 'lime' },
      band: { text: '近さ ＝ 矢印の向き（コサイン類似度）', mark: '矢印の向き' },
    },
  ],
});
