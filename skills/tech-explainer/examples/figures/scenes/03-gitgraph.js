// 図の型 gitgraph（Git のツリー）の見本。元の tech の Git のツリー（申込画面の改修の流れ）と同じ話の形:
// main から fix/login を分けてログインの不具合を直し、確かめて（補足「テスト合格」）、レビューの承認で main に合わせ（補足「レビュー承認」）、
// main の点に旗「本番」を付ける。段ごとに色の違う太い線（main は灰・枝は水色）、斜めに分かれて斜めに合わさる線、合わさった点は白抜きの輪、
// 点の名前は点の下、補足は上の帯の札から点線で点へ。型で並べて（figures）、決まった動き（reveal・trace）で出してたどる。
// main を枝へ取り込む線（上の段から下の段への merge）も描ける（型のデータの書き方は engine/figures/gitgraph.js の先頭）
SCENES.push({
  no: 3,
  title: 'ブランチを分けて直し、main に戻す',
  mark: 'ブランチ',
  subtitle: '型：Git のツリー（gitgraph）',
  figures: [{
    id: 'g', type: 'gitgraph',                                             // area を省くと既定の置き場所（幅 1720）
    branches: ['main', 'fix/login'],                                       // 段の色は上から灰（main）・水色（枝）。{ name, tone } で選べる
    events: [
      { type: 'commit', branch: 'main', label: 'いま' },                                          // g.1
      { type: 'branch', branch: 'fix/login', from: 'main' },                                     // （点は足さない）
      { type: 'commit', branch: 'fix/login', label: '直す' },                                     // g.3（分かれる線が斜めに下りて入る）
      { type: 'commit', branch: 'fix/login', label: '確かめる', note: 'テスト合格' },               // g.4（補足 g.4.note）
      { type: 'merge', branch: 'main', from: 'fix/login', label: 'マージ', note: 'レビュー承認' },  // g.5（白抜きの輪。合わさる線が斜めに上がる）
      { type: 'commit', branch: 'main', label: '出す' },                                          // g.6
      { type: 'tag', branch: 'main', label: '本番' },                                             // g.7（g.6 の真上の旗）
    ],
  }],
  steps: [
    {
      caption: 'main から枝 fix/login を分けて、ログインの不具合を直します。',
      motion: [{ do: 'reveal', on: 'g', at: 0.3, only: ['g.main', 'g.1', 'g.1.msg', 'g.fix/login', 'g.3', 'g.3.msg'] }],
    },
    {
      caption: '直したら確かめます。テストが通ったことを、上の札で示します。',
      motion: [{ do: 'reveal', on: 'g', at: 0.2, only: ['g.4', 'g.4.msg', 'g.4.note'] }],
    },
    {
      caption: 'レビューで承認されたら、main に合わせます（マージ）。',
      motion: [{ do: 'reveal', on: 'g', at: 0.3, only: ['g.5', 'g.5.msg', 'g.5.note'] }],
    },
    {
      // 残りも only で書く（only なしの reveal は、出した点の波紋〈補足・マージの拍〉をもう一度鳴らす）
      caption: 'main に旗「本番」を付けて、本番に出します。',
      motion: [{ do: 'reveal', on: 'g', at: 0.3, only: ['g.6', 'g.6.msg', 'g.7'] }],
    },
    {
      caption: '時間の順にたどると、直した流れが追えます。',
      motion: [{ do: 'trace', on: 'g', at: 0.3 }],
    },
  ],
});
