// 図の型 numbers（数字のカード）の見本。LLM の利用量のアラートの決まり 3 つ（数字は例）。
// 型で並べて（figures）、決まった動き（reveal）を only で 1 枚ずつ出す。型の字を消す（omit）を使う。
// 型のデータの書き方は engine/figures/numbers.js の先頭
const CARD = i => [`n.${i}`, `n.${i}.title`, `n.${i}.value`, `n.${i}.unit`, `n.${i}.note`].filter(id => id !== 'n.2.note');
const ALL = [1, 2, 3].flatMap(CARD);
SCENES.push({
  no: 23,
  title: '利用量のアラートの決まり',
  mark: 'アラート',
  subtitle: '型：数字のカード（numbers）・数字は例',
  figures: [{
    id: 'n', type: 'numbers',
    kpis: [
      { title: 'しきい値', value: 80, unit: '％', note: '超えたら Slack へ' },
      { title: '見る間隔', value: 10, unit: '分', note: 'pg_cron で回す' },
      { title: '見るアカウント', value: 6, unit: '件', note: '止まったものは外す' },
    ],
    omit: ['n.2.note'], // ① 型の字を消す（間隔の補足は無くても分かる）
  }],
  steps: [
    {
      caption: '利用量が 80％ を超えたら、Slack へ知らせます。',
      motion: [{ do: 'reveal', on: 'n', at: 0.3, only: CARD(1) }],
    },
    {
      caption: '利用量は 10 分ごとに見に行きます。',
      motion: [{ do: 'reveal', on: 'n', at: 0.2, only: CARD(2) }],
    },
    {
      caption: '見るのは 6 件のアカウントです。',
      motion: [{ do: 'reveal', on: 'n', at: 0.2, only: CARD(3) }],
    },
    {
      caption: 'いちばん大事なのは、知らせるしきい値です。',
      set: Object.fromEntries(CARD(2).concat(CARD(3)).map(id => [id, 'dim'])),
      motion: [{ do: 'ripple', on: 'n.1.value', at: 0.4 }],
    },
    {
      caption: '3 つがそろうと、上限の前に気づけます。',
      set: Object.fromEntries(ALL.map(id => [id, 'plain'])),
      motion: [1, 2, 3].map((i, k) => ({ do: 'ripple', on: `n.${i}.value`, at: 0.3 + k * 0.35 })),
    },
  ],
});
