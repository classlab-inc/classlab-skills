// 図の型 screen（画面の略図）の見本。portal の LLM の利用量のアラートの、しきい値を変える画面。
// 型で並べて（figures）、決まった動き（reveal・trace）で出す。型の外に自分の箱（Slack への知らせ）を足し、説明の番号とつなぐ。
// 型のデータの書き方は engine/figures/screen.js の先頭
const CALLS = n => [`s.${n}.num`, `s.${n}`];
SCENES.push({
  no: 27,
  title: 'アラートのしきい値を変える画面',
  mark: 'しきい値',
  subtitle: '型：画面の略図（screen）',
  figures: [{
    id: 's', type: 'screen', area: [100, 270, 1720, 600],
    areas: [
      { label: '上の帯', pos: 'header', kind: 'nav' },
      { label: 'サイドバー', pos: 'left', kind: 'list' },
      { label: 'アカウントの一覧', pos: 'main', kind: 'table' },
      { label: 'しきい値', pos: 'right', kind: 'form' },
    ],
    callouts: [
      { n: 1, text: 'サイドバーで limit を開く', area: 'サイドバー' },
      { n: 2, text: 'アカウントの行を選ぶ', area: 'アカウントの一覧' },
      { n: 3, text: 'しきい値を変えて保存', area: 'しきい値' },
    ],
  }],
  nodes: [
    // 型の外に自分で足す箱（3 番の説明の丸とつなぐ）
    { id: 'slack', kind: 'box', state: 'plain', icon: 'chat', layout: 'row', x: 1360, y: 790, w: 400, h: 80, label: 'Slack に知らせ', hidden: true },
  ],
  // via の x は 3 の丸の真ん中（図は size: 'auto' で大きくなるので、大きくしたあとの丸の場所。via は絶対座標で図と一緒に動かない。
  // 1212 はテーマ tech・dark・podcast のどれでも丸の下の辺の中なので、丸から真下に下りる）
  edges: [{ id: 'toSlack', from: 's.3.num', to: 'slack', fromSide: 'b', toSide: 'l', via: [[1212, 830]], hidden: true }],
  steps: [
    {
      caption: 'portal の limit の画面は、4 つの区画でできています。',
      motion: [{ do: 'reveal', on: 's', at: 0.3, only: ['s.window', 's.dot.1', 's.dot.2', 's.dot.3', 's.url', 's.area.1', 's.area.2', 's.area.3', 's.area.4'] }],
    },
    { caption: 'サイドバーで、limit の画面を開きます。', motion: [{ do: 'reveal', on: 's', at: 0.3, only: CALLS(1) }, { do: 'trace', on: 's', at: 1.2, to: 's.1' }] },
    { caption: '一覧から、しきい値を変えたいアカウントを選びます。', set: { 's.1.num': 'plain' }, motion: [{ do: 'reveal', on: 's', at: 0.3, only: CALLS(2) }, { do: 'trace', on: 's', at: 1.2, to: 's.2' }] },
    { caption: '右の欄でしきい値を変えて、保存します。', set: { 's.2.num': 'plain' }, motion: [{ do: 'reveal', on: 's', at: 0.3, only: CALLS(3) }, { do: 'trace', on: 's', at: 1.2, to: 's.3' }] },
    {
      caption: '利用量がしきい値を超えると、Slack に知らせが届きます。',
      set: { 's.3.num': 'plain' },
      motion: [{ do: 'grow', on: 'toSlack', at: 0.3, dur: 0.6 }, { do: 'pop', on: 'slack', at: 0.7 }, { do: 'ripple', on: 'slack', at: 1.2 }],
    },
  ],
});
