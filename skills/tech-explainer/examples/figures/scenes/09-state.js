// 図の型 state（状態遷移図）の見本。LLM のアカウントの状態。元の tech（slidegen）の 39.png と同じ形:
// 開始の丸（上に「登録」）→ pending ⇄ active（行きは上の弧・帰りは下の弧）→ disabled、active の下に止まる状態 error、error から pending へ点線の斜めの線。
// 型で並べて（figures）、決まった動き（reveal の only で段ごとに出す・trace の from・to でたどる）を使う。止まる状態（stop）は最初から warn の輪郭で、
// 着くと困ったことの見た目。線の札は線の横の字。
// 型の外に自分の箱（Slack）を足して、型の状態（error）と点線でつなぐ。型のデータの書き方は engine/figures/state.js の先頭
SCENES.push({
  no: 9,
  title: 'LLM のアカウントの状態',
  mark: '状態',
  subtitle: '型：状態遷移図（state）',
  figures: [{
    id: 's', type: 'state', area: [100, 270, 1720, 600],
    start: { to: 'pending', label: '登録' },
    states: [
      { name: 'pending', sub: 'ログイン待ち' },
      { name: 'active', sub: '使える' },
      { name: 'error', sub: '止まった', stop: true, pos: 'bottom' },   // active の真下（下の段）。止まる状態は最初から warn の輪郭
      { name: 'disabled', sub: '外した' },
    ],
    transitions: [
      { from: 'pending', to: 'active', label: 'ログイン' },            // 往復の行き（上の弧）
      { from: 'active', to: 'pending', label: 'トークン失効' },        // 往復の帰り（下の弧）
      { from: 'active', to: 'disabled', label: '外す' },               // 往復の無い右隣（まっすぐ）
      { from: 'active', to: 'error', label: '更新に失敗' },            // 真下（縦の線。札は右）
      { from: 'error', to: 'pending', label: 'ログインし直す', dotted: true }, // 下の段から別の列へ（斜めの点線。札は外側の横）
    ],
  }],
  nodes: [
    // 型の外に自分で足す箱（下の段の error の右。止まったことを知らせる先）
    { id: 'alert', kind: 'box', layout: 'row', icon: 'chat', state: 'plain', x: 1484, y: 750, w: 300, h: 100, label: 'Slack', sub: '知らせる', hidden: true },
  ],
  edges: [{ id: 'toAlert', from: 's.error', to: 'alert', dotted: true, hidden: true }],
  steps: [
    {
      caption: 'LLM のアカウントは、登録するとログイン待ちから始まります。',
      motion: [{ do: 'reveal', on: 's', at: 0.3, only: ['s.start', 's.start.label', 's.pending', 's.active', 's.disabled'] }],
    },
    {
      caption: 'ログインすると active になり、利用量を取れます。',
      motion: [{ do: 'trace', on: 's', at: 0.2, to: 'active' }],
    },
    {
      caption: 'トークンが失効すると、ログイン待ちに戻ります。',
      motion: [{ do: 'trace', on: 's', at: 0.2, from: 'active', to: 'pending' }],
    },
    {
      // 止まる状態は最初から warn の輪郭。同じステップで reveal と trace が同じ名前を動かすと、trace の set の時刻まで出ないので、出すだけにする
      caption: 'トークンの更新に失敗すると、error で止まります。',
      set: { 's.pending': 'plain', 's.active': 'plain', 's.start-pending': 'plain', 's.pending-active': 'plain', 's.active-pending': 'plain' },
      motion: [{ do: 'reveal', on: 's', at: 0.2, only: ['s.error', 's.error-pending'] }],   // 斜めの点線も error のあとに伸ばす
    },
    {
      caption: '止まったことは、Slack に知らせます。',
      set: { 's.error': 'problem', toAlert: 'plain' },
      motion: [{ do: 'pop', on: 'alert', at: 0.3 }, { do: 'grow', on: 'toAlert', at: 0.6, dur: 0.5 }, { do: 'ripple', on: 'alert', at: 1.2 }],
    },
    {
      caption: 'ログインし直すと、ログイン待ちからやり直します。',
      motion: [{ do: 'trace', on: 's', at: 0.2, from: 'error', to: 'pending' }],
    },
    {
      caption: '使わなくなったアカウントは、disabled へ外します。',
      set: { 's.error': 'plain', 's.error-pending': 'plain', 's.active-error': 'plain', 's.pending': 'plain' },
      motion: [{ do: 'trace', on: 's', at: 0.2, from: 'pending', to: 'disabled' }],
    },
  ],
});
