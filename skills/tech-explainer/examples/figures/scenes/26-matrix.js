// 図の型 matrix（2×2 のマトリクス）の見本。検索のやり方を「速さ×正確さ」に置く。
// 型で並べて（figures）、決まった動き（reveal・trace）で出す。型の箱の場所を 1 つ直す（edit の dx）。
// 型のデータの書き方は engine/figures/matrix.js の先頭
SCENES.push({
  no: 26,
  title: '検索のやり方を速さと正確さで比べる',
  mark: '速さと正確さ',
  subtitle: '型：2×2 のマトリクス（matrix）',
  figures: [{
    id: 'm', type: 'matrix', area: [80, 250, 1760, 630],
    xAxis: { low: '遅い', high: '速い' },
    yAxis: { low: '粗い', high: '正確' },
    quadrants: { tr: '目指す所' },
    items: [
      { label: 'rerank', quadrant: 'tr', highlight: true },
      { label: 'Agent RAG', quadrant: 'tl' },
      { label: 'キーワード検索', quadrant: 'br' },
      { label: '資料を全部渡す', quadrant: 'bl' },
    ],
    edit: { 'm.4': { dx: -60 }, 'm.4.dot': { dx: -60 } },      // ① 型の箱の場所を直す（全部渡すのは、いちばん遅い）
  }],
  steps: [
    {
      caption: '検索のやり方を、速さと正確さの 2 つの軸で並べます。',
      motion: [{ do: 'reveal', on: 'm', at: 0.3, only: ['m.q.tl', 'm.q.tr', 'm.q.bl', 'm.q.br', 'm.axis.l', 'm.axis.r', 'm.axis.t', 'm.axis.b', 'm.x.low', 'm.x.high', 'm.y.low', 'm.y.high'] }],
    },
    { caption: 'キーワード検索は速いけれど、意味の近さを見ません。', motion: [{ do: 'reveal', on: 'm', at: 0.3, only: ['m.3', 'm.3.dot'] }] },
    { caption: '資料を全部渡すと、遅いうえに読み落とします。', motion: [{ do: 'reveal', on: 'm', at: 0.3, only: ['m.4', 'm.4.dot'] }] },
    { caption: 'Agent RAG は正確ですが、何度も探すので遅くなります。', motion: [{ do: 'reveal', on: 'm', at: 0.3, only: ['m.2', 'm.2.dot'] }] },
    { caption: 'rerank を足すと、速さを保ったまま正確になります。', motion: [{ do: 'reveal', on: 'm', at: 0.3, only: ['m.1'] }, { do: 'trace', on: 'm', at: 1.4 }] },
  ],
});
