// 図の型 gantt（時間軸）の見本。LLM の利用量のアラートが止まった 1 日を、目盛りの軸に並べる（元の tech の gantt）。
// 型で並べて（figures）、決まった動き（reveal）で軸 → 行ごとの帯の順に出す。帯は時刻の順に左から伸び、伸びきってから ✕ と字が出る。
// 型の字を直す（edit）を 1 回使う。型のデータの書き方は engine/figures/gantt.js の先頭
SCENES.push({
  no: 20,
  title: 'アラートが止まった 1 日',
  mark: '止まった',
  subtitle: '型：時間軸（gantt）',
  figures: [{
    id: 'g', type: 'gantt',
    ticks: ['0時', '3時', '6時', '9時', '12時', '15時', '18時'],
    rows: [
      { label: 'cron', bars: [{ from: 0, to: 6, dotted: true, text: '5 分ごとに動いていた' }] },
      { label: '書き戻し', bars: [{ from: 0, to: 0.97, end: 'x', text: '03:00 失敗' }] },
      { label: '状態', bars: [{ from: 0, to: 0.97 }, { from: 0.97, to: 5.6, fill: 'warnTint', text: '12 時間 error のまま', inside: true }, { from: 5.6, to: 6, fill: 'ink' }] },
      { label: 'アラート', bars: [{ from: 0, to: 0.97, end: 'x', text: '届かなくなる' }] },
    ],
    edit: { 'g.2.1.text': { label: '03:00 504' } },               // ① 型の字を 1 つだけ直す（✕ の右の字）
  }],
  steps: [
    { caption: '止まった 1 日を、時刻の軸に並べます。', motion: [{ do: 'reveal', on: 'g', at: 0.3, part: 'frame' }] },
    { caption: 'cron は、その日も動き続けていました。', motion: [{ do: 'reveal', on: 'g', at: 0.2, rows: [1] }] },
    { caption: '3 時、トークンの書き戻しが 504 で落ちます。', motion: [{ do: 'reveal', on: 'g', at: 0.2, rows: [2] }] },
    { caption: 'アカウントは error のまま、12 時間止まりました。', motion: [{ do: 'reveal', on: 'g', at: 0.2, rows: [3] }] },
    {
      caption: '同じ時刻から、Slack のアラートも届きません。',
      motion: [{ do: 'reveal', on: 'g', at: 0.2, rows: [4] }, { do: 'ripple', on: 'g.3.2', at: 1.6 }],
      set: { 'g.3.2': 'active' }, delay: { 'g.3.2': 1.6 },
    },
  ],
});
