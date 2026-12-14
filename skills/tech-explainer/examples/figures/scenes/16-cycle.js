// 図の型 cycle（循環図）の見本。Claude Code が回す 4 つの段階（読む → 考える → 道具を使う → 結果を見る）。
// 型で並べて（figures）、決まった動き（reveal・trace）で出してたどる。型の外の自分の箱を型の箱とつなぐ例を 1 つ入れる。
// 型のデータの書き方は engine/figures/cycle.js の先頭
SCENES.push({
  no: 16,
  title: 'Claude Code が回す 4 つの段階',
  mark: '4 つの段階',
  subtitle: '型：循環図（cycle）',
  figures: [{
    id: 'c', type: 'cycle', area: [640, 262, 1200, 610],                 // 型の置き場所（右の 3 分の 2）
    center: 'Claude Code',
    steps: [
      { label: '読む', icon: 'doc' },
      { label: '考える', icon: 'ai' },
      { label: '道具を使う', sub: 'テスト・検索', icon: 'terminal' },
      { label: '結果を見る', icon: 'eye' },
    ],
  }],
  nodes: [
    // 型の外に自分で足す箱（型の「結果を見る」の箱とつなぐ）
    { id: 'me', kind: 'person', state: 'plain', x: 110, y: 500, w: 290, h: 150, label: '人が確かめる', hidden: true },
  ],
  edges: [{ id: 'toMe', from: 'c.4', to: 'me', fromSide: 'l', toSide: 'r', label: '報告', hidden: true }],
  steps: [
    {
      caption: 'Claude Code は、4 つの段階を輪のように回します。',
      motion: [{ do: 'reveal', on: 'c', at: 0.3 }],
    },
    {
      caption: '読む・考える・道具を使う・結果を見る、で 1 周です。',
      motion: [{ do: 'trace', on: 'c', at: 0.2 }],
    },
    {
      caption: 'テストが落ちたら、読み直して考え直します。',
      set: { 'c.1-2': 'plain', 'c.2-3': 'plain', 'c.3-4': 'plain', 'c.4-1': 'plain', 'c.2': 'plain', 'c.3': 'plain', 'c.4': 'plain' }, // 前の周の光を戻す
      motion: [{ do: 'trace', on: 'c', at: 0.2, from: 'c.4', to: 'c.2', icon: 'xcircle' }],
    },
    {
      caption: 'テストが通ったら、結果を人に報告します。',
      set: { 'c.4-1': 'plain', 'c.1-2': 'plain', 'c.1': 'done', 'c.2': 'done', 'c.3': 'done', 'c.4': 'active' },
      motion: [{ do: 'pop', on: 'me', at: 0.3 }, { do: 'grow', on: 'toMe', at: 0.5, dur: 0.6 }, { do: 'ripple', on: 'me', at: 1.1 }],
    },
    {
      caption: '人が確かめたら、次の頼みでまた輪が回ります。',
      set: { 'me': 'done', 'toMe': 'done', 'c.4': 'done', 'c.1': 'active' },
    },
  ],
});
