// 図の型 venn（ベン図）の見本。検索の 3 つの手がかりを、半透明の円を重ねて出す（元の tech の venn）。
// 型で並べて（figures）、決まった動き（reveal）で円を 1 つずつ → 真ん中の丸の順に出す。円は半透明で重なってよい（重なりの検査から外す）。
// 型の外に自分の箱を足して、型の真ん中の丸とつなぐ。型のデータの書き方は engine/figures/venn.js の先頭
SCENES.push({
  no: 28,
  title: '検索の 3 つの手がかり',
  mark: '3 つの手がかり',
  subtitle: '型：ベン図（venn）',
  figures: [{
    id: 'v', type: 'venn', area: [100, 270, 1300, 600],
    circles: ['意味の近さ', '言葉の一致', 'つながり'],
    center: '良い\n答え',
  }],
  nodes: [
    // ① 型の外に自分で足す箱（型の真ん中の丸とつなぐ）
    { id: 'hub', kind: 'box', state: 'plain', x: 1480, y: 490, w: 340, h: 120, label: 'portal の検索', sub: '3 つを合わせて使う', hidden: true },
  ],
  edges: [{ id: 'toHub', from: 'v.center', to: 'hub', fromSide: 'r', toSide: 'l', hidden: true }],
  steps: [
    { caption: 'ベクトルの検索は、意味の近さで資料を探します。', motion: [{ do: 'reveal', on: 'v', at: 0.3, circles: [1] }] },
    { caption: 'キーワードの検索は、言葉の一致で探します。', motion: [{ do: 'reveal', on: 'v', at: 0.2, circles: [2] }] },
    { caption: 'グラフは、資料どうしのつながりをたどります。', motion: [{ do: 'reveal', on: 'v', at: 0.2, circles: [3] }] },
    { caption: '3 つが重なる所で、良い答えが返ります。', motion: [{ do: 'reveal', on: 'v', at: 0.3, part: 'center' }] },
    {
      caption: 'portal の検索は、この重なりを目指します。',
      set: { 'v.center': 'active' },
      motion: [{ do: 'grow', on: 'toHub', at: 0.3, dur: 0.6 }, { do: 'pop', on: 'hub', at: 0.8 }, { do: 'ripple', on: 'hub', at: 1.3 }],
    },
  ],
});
