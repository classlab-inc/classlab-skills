// 場面 00 冒頭カード（声なし 4 秒）。題と 4 つの段階
SCENES.push({
  no: 0,
  layout: 'card',
  title: '冒頭カード',
  nodes: [
    { id: 'show', kind: 'text', x: 360, y: 250, w: 1200, h: 60, label: 'RAG の 4 段階｜社内勉強会', size: 40, weight: 800 },
    { id: 'title', kind: 'text', x: 120, y: 360, w: 1680, h: 112, label: '社内の資料に、AI はどう答える？', size: 82, weight: 800, mark: 'どう答える' },
    { id: 's1', kind: 'box', x: 170, y: 600, w: 340, h: 130, label: 'RAG', size: 40, static: true },
    { id: 's2', kind: 'box', x: 590, y: 600, w: 340, h: 130, label: 'rerank', size: 40, static: true },
    { id: 's3', kind: 'box', x: 1010, y: 600, w: 340, h: 130, label: 'GraphRAG', size: 40, static: true },
    { id: 's4', kind: 'box', x: 1430, y: 600, w: 340, h: 130, label: 'Agent RAG', size: 40, static: true },
  ],
  edges: [
    { id: 'a1', from: 's1', to: 's2', arrow: 'end' },
    { id: 'a2', from: 's2', to: 's3', arrow: 'end' },
    { id: 'a3', from: 's3', to: 's4', arrow: 'end' },
  ],
  steps: [{ caption: '', dur: 4 }],
});
