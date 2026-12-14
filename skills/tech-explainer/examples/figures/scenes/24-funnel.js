// 図の型 funnel（絞り込み）の見本。RAG が資料のかたまりを絞り込んで AI に渡すまで。
// 型で並べて（figures）、決まった動き（reveal・trace）で出してたどる。型の外に自分の箱（AI）を足し、いちばん下の段とつなぐ。
// 型のデータの書き方は engine/figures/funnel.js の先頭
SCENES.push({
  no: 24,
  title: 'RAG は資料を絞り込んで渡す',
  mark: '絞り込んで',
  subtitle: '型：絞り込み（funnel）',
  figures: [{
    id: 'f', type: 'funnel', area: [100, 270, 1360, 600],          // 型の置き場所（右に AI の箱を置く）
    unit: '件',
    stages: [
      { label: '全部のかたまり', value: 12000 },
      { label: '近い候補', value: 100 },
      { label: '並べ直した上位', value: 10 },
      { label: 'AI に渡す', value: 3 },
    ],
  }],
  nodes: [
    // 型の外に自分で足す箱（型のいちばん下の段とつなぐ）
    { id: 'ai', kind: 'ai', state: 'plain', x: 1540, y: 738, w: 280, h: 116, label: 'AI が答える', hidden: true },
  ],
  edges: [{ id: 'toAi', from: 'f.4', to: 'ai', fromSide: 'r', toSide: 'l', hidden: true }],
  steps: [
    { caption: 'RAG は、資料のかたまりを段階的に絞り込みます。', motion: [{ do: 'reveal', on: 'f', at: 0.3 }] },
    { caption: 'まず、質問に意味が近いかたまりを 100 件にしぼります。', motion: [{ do: 'trace', on: 'f', at: 0.2, to: 'f.2' }] },
    { caption: 'rerank で並べ直して、上位の 10 件を残します。', motion: [{ do: 'trace', on: 'f', at: 0.2, to: 'f.3' }] },
    {
      caption: 'AI に渡すのは、最後の 3 件だけです。',
      motion: [{ do: 'trace', on: 'f', at: 0.2, to: 'f.4' }, { do: 'pop', on: 'ai', at: 2.6 }, { do: 'grow', on: 'toAi', at: 2.9, dur: 0.6 }],
    },
    {
      caption: '絞り込むほど、AI は少ない資料で確かに答えられます。',
      set: { 'f.4': 'done', toAi: 'done', ai: 'active' },
      motion: [{ do: 'ripple', on: 'ai', at: 0.3 }],
    },
  ],
});
