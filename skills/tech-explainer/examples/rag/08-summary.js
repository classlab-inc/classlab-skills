// 場面 06 まとめ。4 つの比べる表（行＝やり方、列＝足すもの・効く質問・遅さ・portal）→ 足していく順を矢印で
const COLS = [
  { key: 'add', x: 380, w: 370 },
  { key: 'ask', x: 770, w: 300 },
  { key: 'cost', x: 1090, w: 330 },
  { key: 'dev', x: 1440, w: 400 },
];
const ROWS = [
  { id: 'rag', name: 'RAG', add: '近さで探す', ask: '「何％？」', cost: '速い', dev: '済み' },
  { id: 'rr', name: 'rerank', add: '並べて読む', ask: '「どこ？」', cost: '少し遅い', dev: '未着手' },
  { id: 'gr', name: 'GraphRAG', add: 'つながりをたどる', ask: '「影響は？」', cost: '準備が重い', dev: '一部（つながりだけ）' },
  { id: 'ag', name: 'Agent RAG', add: '考えて繰り返す', ask: '「なぜ？」', cost: 'いちばん遅い', dev: 'MCP の道具' },
];
const ROW_Y = (i) => 300 + i * 136;
const HEADS = [
  { id: 'hAdd', x: 380, w: 370, text: '足すもの' },
  { id: 'hAsk', x: 770, w: 300, text: '効く質問' },
  { id: 'hCost', x: 1090, w: 330, text: '遅さ・費用' },
  { id: 'hDev', x: 1440, w: 400, text: 'portal' },
];
const cellIds = [];
const nodes = HEADS.map((h) => ({ id: h.id, kind: 'text', x: h.x, y: 256, w: h.w, h: 36, label: h.text, size: 26, weight: 800, align: 'center' }));
ROWS.forEach((r, i) => {
  nodes.push({ id: `n_${r.id}`, kind: 'box', x: 100, y: ROW_Y(i), w: 260, h: 80, label: r.name, size: 32 });
  COLS.forEach((c) => {
    const id = `${c.key}_${r.id}`;
    cellIds.push(id);
    const n = { id, kind: 'box', x: c.x, y: ROW_Y(i), w: c.w, h: 80, label: r[c.key], size: 28, static: true };
    if (c.key === 'dev' && r.devSub) { n.sub = r.devSub; n.size = 28; }
    nodes.push(n);
  });
});
const nameIds = ROWS.map((r) => `n_${r.id}`);
const stagger = {};
ROWS.forEach((r, i) => {
  stagger[`n_${r.id}`] = i * 0.5;
  COLS.forEach((c) => { stagger[`${c.key}_${r.id}`] = i * 0.5 + 0.15; });
});
const toNext = {};
cellIds.forEach((id) => { toNext[id] = 'next'; });
const toDim = {};
cellIds.forEach((id) => { toDim[id] = 'dim'; });
const flow = [
  { id: 'f1', from: 'n_rag', to: 'n_rr', text: '順位がずれたら' },
  { id: 'f2', from: 'n_rr', to: 'n_gr', text: 'つながりを聞くなら' },
  { id: 'f3', from: 'n_gr', to: 'n_ag', text: '何度も調べるなら' },
];

SCENES.push({
  no: 8,
  title: 'まとめ：4 つは足していく',
  mark: '足していく',
  subtitle: '別物ではなく、困ったら 1 つずつ足す',
  nodes,
  edges: flow.map((f) => ({ id: f.id, from: f.from, to: f.to, fromSide: 'b', toSide: 't', hidden: true })),
  steps: [
    {
      caption: '4 つは別物ではなく、足していくものです。',
      dur: 6,
      set: Object.assign({}, nameIds.reduce((a, id) => Object.assign(a, { [id]: 'done' }), {})),
      delay: stagger,
    },
    {
      caption: 'まず RAG。順位がずれたら rerank。\nつながりを聞くなら GraphRAG。何度も調べるなら Agent RAG です。',
      dur: 10,
      set: Object.assign({}, flow.reduce((a, f, i) => Object.assign(a, { [f.id]: 'active' }), {})),
      delay: { f1: 0, f2: 1.4, f3: 2.8 },
      badges: flow.map((f, i) => ({ on: f.id, text: f.text, tone: 'lime', pos: 'right' })),
      status: { text: '足していく順', tone: 'lime' },
    },
  ],
});
