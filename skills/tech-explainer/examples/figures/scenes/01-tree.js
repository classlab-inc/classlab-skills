// 図の型 tree（ロジックツリー）の見本。答えが外れる理由 4 つと、RAG に足すやり方。
// 型で並べて（figures）、決まった動き（reveal・trace）で出してたどる。結論は濃紺の塗り、理由は横長の箱で字を左に、
// 根拠（note）は理由の箱の右に薄い字で、打ち手（next）は矢印の先の 3 列目の箱。型の箱を直す（edit）・消す（omit）・
// 型の外に自分の箱を足して型の箱とつなぐ、を 1 回ずつ使う。型のデータの書き方は engine/figures/tree.js の先頭
const NEXTS = ['t.1.next', 't.2.next', 't.3.next', 't.4.next'];
SCENES.push({
  no: 1,
  title: '答えが外れる理由と、足すやり方',
  mark: '足すやり方',
  subtitle: '型：ロジックツリー（tree）',
  figures: [{
    id: 't', type: 'tree', area: [100, 270, 1330, 600],             // 型の置き場所（左の 4 分の 3）
    heads: ['結論', '理由', '足すやり方'],
    root: '答えが\n外れる',
    branches: [
      { title: '資料を読んでいない', sub: 'そもそも渡していない', next: { label: 'RAG', sub: '近さで探して渡す' } },
      { title: '並び順が悪い', sub: '近いだけで選んでいる', note: '正解は 8 位', next: { label: 'rerank', sub: '並べ直す' } }, // note: 根拠の字
      { title: 'つながりが見えない', sub: '影響をたどれない', next: { label: 'GraphRAG', sub: 'つながりをたどる' } },
      { title: '1 回で探しきれない', sub: '足りないと気づけない', next: { label: 'Agent RAG', sub: '考えて探し直す' } },
    ],
    edit: { 't.3': { sub: '影響や原因をたどれない' } },             // ① 型の箱を 1 つだけ直す
    omit: ['t.head.root'],                                         // ② 型の箱を消す（「結論」の見出しは無くても分かる）
  }],
  nodes: [
    // ③ 型の外に自分で足す箱（型の Agent RAG の箱とつなぐ）
    { id: 'tools', kind: 'box', state: 'plain', x: 1510, y: 754, w: 310, h: 108, label: '道具として使う', sub: '探す・並べ直す・たどる', hidden: true },
  ],
  edges: [{ id: 'toTools', from: 't.4.next', to: 'tools', hidden: true }],
  steps: [
    {
      caption: '答えが外れるとき、理由を 4 つに分けて考えます。',
      motion: [{ do: 'reveal', on: 't', at: 0.3, only: ['t.root', 't.1', 't.2', 't.2.note', 't.3', 't.4', 't.head.branch'] }],
    },
    {
      caption: '理由ごとに、RAG に足すやり方が決まります。',
      motion: [{ do: 'reveal', on: 't', at: 0.2, only: NEXTS.concat(['t.head.next']) }],
    },
    {
      caption: '資料を読んでいないなら、RAG を足します。',
      motion: [{ do: 'trace', on: 't', at: 0.2, to: 't.1' }],
    },
    {
      caption: 'Agent RAG は、ほかのやり方を道具として使います。',
      set: { 't.1.next': 'plain', 't.root-1': 'plain', 't.1-next': 'plain', 't.4.next': 'active' }, // 前のたどりの光った線も戻す
      motion: [{ do: 'pop', on: 'tools', at: 0.4 }, { do: 'grow', on: 'toTools', at: 0.6, dur: 0.6 }, { do: 'ripple', on: 'tools', at: 1.2 }],
    },
    {
      caption: 'どれを足すかは、外れ方を見て選びます。',
      set: Object.fromEntries(NEXTS.map(id => [id, 'active']).concat([['toTools', 'done'], ['tools', 'done']])),
    },
  ],
});
