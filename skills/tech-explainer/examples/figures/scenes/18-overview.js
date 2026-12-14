// 図の型 overview（全体像）の見本。LLM の利用量のアラート（portal）の 6 つの段を、3 つの帯で見せる。
// 型で並べて（figures）、決まった動き（reveal・trace）で出してたどる。型の箱を消す（omit）を 1 回使う。
// 場面の頭に置いて trace で「今ここ」を光らせると、章の扉の地図にもなる。型のデータの書き方は engine/figures/overview.js の先頭
SCENES.push({
  no: 18,
  title: '利用量のアラートの全体像',
  mark: '全体像',
  subtitle: '型：全体像（overview）',
  figures: [{
    id: 'o', type: 'overview',
    groups: [
      { label: '集める', steps: [{ label: '取得', who: 'pg_cron' }, { label: '記録', who: 'DB' }] },
      { label: '判定', steps: [{ label: '比べる', who: 'しきい値' }, { label: '宛先', who: '担当者' }] },
      { label: '知らせる', steps: [{ label: '投稿', who: 'Slack' }, { label: '表示', who: 'portal' }] },
    ],
    omit: ['o.2.who'],                                                    // 型の箱を消す（「記録」の下の DB は言わなくても分かる）
  }],
  steps: [
    {
      caption: 'LLM の利用量のアラートは、3 つの段で動きます。',
      motion: [{ do: 'reveal', on: 'o', at: 0.3 }],
    },
    {
      caption: 'まず 10 分ごとに使用率を取得し、記録します。',
      motion: [{ do: 'trace', on: 'o', at: 0.2, to: 'o.2' }],
    },
    {
      caption: '記録した値をしきい値と比べ、知らせる相手を決めます。',
      set: { 'o.2': 'done' },
      motion: [{ do: 'trace', on: 'o', at: 0.2, from: 'o.2', to: 'o.4' }],
    },
    {
      caption: 'Slack に投稿し、portal の画面にも出します。',
      set: { 'o.4': 'done' },
      motion: [{ do: 'trace', on: 'o', at: 0.2, from: 'o.4', to: 'o.6' }],
    },
    {
      caption: '章の頭に置けば、今どこにいるかの地図になります。',
      set: { 'o.6': 'done', 'o.4': 'active' },
    },
  ],
});
