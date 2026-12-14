// 図の型 table（比較表）の見本。LLM の利用量のアラートを、どこへ送るかを比べる。
// 並べ方はまとめの場面の比較表（左に水色の名前の箱・上に見出し・白いセルの格子）、注目の列（highlight）は元の tech と同じ薄い水色の帯。
// 型の外に自分の箱（今の portal）を足して、型のセルとつなぐ。型のデータの書き方は engine/figures/table.js の先頭
SCENES.push({
  no: 10,
  title: 'アラートをどこへ送るか',
  mark: 'どこへ送るか',
  subtitle: '型：比較表（table）',
  figures: [{
    id: 'tb', type: 'table', area: [100, 270, 1330, 600],
    columns: ['メール', 'Slack の DM', 'チャンネル'],
    rows: [
      { label: 'すぐ気づく', cells: ['✕', '○', '○'] },
      { label: '履歴が残る', cells: ['○', '△', '○'] },
      { label: 'みんなで見る', cells: ['✕', '✕', '○'] },
      { label: '設定の手間', cells: ['少ない', '人ごとに要る', '1 か所'] },
    ],
    highlight: 'チャンネル',
  }],
  nodes: [
    { id: 'now', kind: 'box', layout: 'row', icon: 'chat', state: 'plain', hidden: true, x: 1462, y: 683, w: 360, h: 104, label: '今の portal', sub: '#usage-alert' },
  ],
  edges: [{ id: 'toNow', from: 'tb.4.3', to: 'now', fromSide: 'r', toSide: 'l', hidden: true }],
  steps: [
    {
      caption: 'LLM の利用量のアラートを、どこへ送るか比べます。',
      motion: [{ do: 'reveal', on: 'tb', at: 0.3 }],
    },
    {
      caption: 'メールは履歴が残りますが、すぐには気づけません。',
      motion: [{ do: 'trace', on: 'tb', at: 0.2, col: 'メール' }],
    },
    {
      caption: 'チャンネルなら、すぐ気づけて、みんなで見られます。',
      set: { 'tb.1.1': 'plain', 'tb.2.1': 'plain', 'tb.3.1': 'plain', 'tb.4.1': 'plain' },
      motion: [{ do: 'trace', on: 'tb', at: 0.3, col: 'チャンネル' }],
    },
    {
      caption: 'portal は、チャンネル 1 か所に送っています。',
      motion: [{ do: 'grow', on: 'toNow', at: 0.3, dur: 0.6 }, { do: 'pop', on: 'now', at: 0.8 }, { do: 'ripple', on: 'now', at: 1.4 }],
    },
    {
      caption: '設定は 1 か所なので、人が増えても手間は増えません。',
      set: { now: 'done', toNow: 'done' },
      motion: [{ do: 'ripple', on: 'tb.4.3', at: 0.3 }],
    },
  ],
});
