// 図の型 sequence（UML のシーケンス図）の見本。Claude Code が MCP サーバーを通して portal の API を呼び、DB から答えを持ち帰る。
// 型で並べて（figures）、決まった動き（reveal・trace）で出してたどる。型のメッセージの札を 1 つだけ直す（edit）を使う。
// 型のデータの書き方は engine/figures/sequence.js の先頭
const ACTS = ['s.1.a1', 's.2.a1', 's.3.a1', 's.4.a1'];
SCENES.push({
  no: 19,
  title: 'MCP で portal を検索する流れ',
  mark: 'MCP',
  subtitle: '型：シーケンス図（sequence）',
  figures: [{
    id: 's', type: 'sequence',
    participants: [
      { label: 'Claude Code', icon: 'terminal' }, { label: 'MCP サーバー', icon: 'server' },
      { label: 'portal API', icon: 'api' }, { label: 'DB', icon: 'database' },
    ],
    messages: [
      { from: 'Claude Code', to: 'MCP サーバー', label: 'search_docs' },
      { from: 2, to: 3, label: 'GET /search' },
      { from: 3, to: 4, label: 'SELECT' },
      { from: 4, to: 3, label: '3 行', reply: true },
      { from: 3, to: 2, label: 'JSON', reply: true },
      { from: 2, to: 1, label: '結果 3 件', reply: true },
    ],
    edit: { 's.m2': { label: 'GET /api/v1/search' } }, // ① 型のメッセージの札を 1 つだけ直す
  }],
  steps: [
    {
      caption: '登場するのは Claude Code・MCP サーバー・\nportal の API・DB の 4 つです。',
      motion: [{ do: 'reveal', on: 's', at: 0.3, only: ['s.1', 's.2', 's.3', 's.4'] }],
    },
    {
      caption: '縦の点線が時間の流れ、横の矢印がやり取りです。',
      motion: [{ do: 'reveal', on: 's', at: 0.2 }],
    },
    {
      caption: '検索の依頼が、API を通って DB まで届きます。',
      motion: [{ do: 'trace', on: 's', at: 0.2, to: 's.m3' }],
    },
    {
      caption: '答えは点線の矢印で、来た道を逆に戻ります。',
      motion: [{ do: 'trace', on: 's', at: 0.2, from: 's.m4' }],
    },
    {
      caption: '細い箱は、呼ばれてから答えを返すまでの時間です。',
      set: Object.fromEntries(['s.m1', 's.m2', 's.m3', 's.m4', 's.m5', 's.m6'].map(id => [id, 'plain'])),
      motion: ACTS.map((id, i) => ({ do: 'ripple', on: id, at: 0.3 + i * 0.3 })),
    },
  ],
});
