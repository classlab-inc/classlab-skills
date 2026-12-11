// 技術資料の図の型（lib/layouts/engineering.mjs）のサンプル。layouts.test.mjs の SAMPLES にも入れる。
// 中身は 2026-11-26 の 社内のジョブ制御ガイド（エンジニア向け）で、custom で描いて目で確かめた図。

export const ENGINEERING_SAMPLES = {
  arch: {
    layout: 'arch',
    heading: '全体構成（いま）',
    columns: [
      { nodes: ['CSVアップロード', 'API受付', { label: 'Sweep（1分）', note: 'stgは無し' }] },
      { nodes: [{ label: 'C', sub: 'starter（Lambda）', tone: 'sol' }] },
      { nodes: [{ label: 'W ×並列数', sub: 'ECS Fargate', tone: 'hi', stack: true }] },
      { nodes: ['外部サイト'] },
    ],
    store: { label: 'Q：PostgreSQL', sub: 'jobs・account_locks' },
    edges: [
      { from: 'CSVアップロード', to: 'C' },
      { from: 'API受付', to: 'C' },
      { from: 'Sweep（1分）', to: 'C' },
      { from: 'C', to: 'W ×並列数', label: 'RunTask' },
      { from: 'W ×並列数', to: '外部サイト' },
      { from: 'W ×並列数', to: 'Q：PostgreSQL', label: 'take_next_work' },
      { from: 'C', to: 'Q：PostgreSQL', label: '数える', dashed: true },
    ],
  },
  flowchart: {
    layout: 'flowchart',
    heading: 'Wの処理ループ',
    nodes: [
      { label: '起動（約43秒）', type: 'start' },
      { label: 'ジョブと錠を取る', note: 'take_next_work' },
      '外部サイトにログイン',
      { label: '明細を1件処理', tone: 'sol' },
      { label: '20件か45分？', type: 'decision', yes: 'はい' },
      '待ちに戻す',
      { label: '同じ錠で次のジョブ？', type: 'decision' },
    ],
    loops: [
      { from: 5, to: 4, label: 'いいえ', side: 'right' },
      { from: 7, to: 4, label: 'あり', side: 'left' },
    ],
    exit: { from: 7, label: 'なし', box: '錠を返して終了' },
    notes: [{ title: '仕事が続く限り降りない', desc: '1本が9ジョブ・8時間25分' }],
  },
  state: {
    layout: 'state',
    heading: 'ジョブの状態',
    states: [
      { name: 'queued', sub: '待ち' },
      { name: 'running', sub: '処理中', tone: 'hi' },
      { name: 'done', sub: '完了', tone: 'sol' },
      { name: 'stopped', sub: '止めた', tone: 'warn' },
    ],
    start: { to: 'queued', label: '受付' },
    transitions: [
      { from: 'queued', to: 'running', label: 'Wが取る' },
      { from: 'running', to: 'queued', label: '20件か45分で譲る' },
      { from: 'running', to: 'done', label: '全明細を処理' },
      { from: 'running', to: 'stopped', label: '証明書切れ' },
      { from: 'stopped', to: 'queued', label: '原因が解消', dashed: true },
    ],
  },
  gantt: {
    layout: 'gantt',
    heading: '11/26 stgで止まった流れ',
    ticks: ['18時', '21時', '0時', '3時', '6時', '9時', '12時', '15時'],
    rows: [
      { label: 'Sweep', bars: [{ from: 0, to: 7, tone: 'dashed', text: '11/24に消えていた' }] },
      { label: 'W #1', bars: [{ from: 0, to: 0.7, tone: 'sol', end: 'x', text: '20:08 降りる' }] },
      { label: 'W #3', bars: [{ from: 0, to: 3.4, tone: 'sol', end: 'x', text: '04:18 降りる' }] },
      { label: '処理', bars: [{ from: 0, to: 3.5, tone: 'hi' }, { from: 3.5, to: 6.2, tone: 'warn', text: '8時間 停止', inside: true }, { from: 6.2, to: 7, tone: 'sol' }] },
    ],
  },
  tree: {
    layout: 'tree',
    heading: 'なぜこう変えるか',
    root: ['いまの形に', 'Sweepを足す'],
    branches: [
      { title: '原因はSweepの不在だけ', note: '週末は完走した' },
      { title: '毎回起動は遅い', note: '20件ごとに起動43秒' },
      { title: '常駐は高い', note: '1本 月13,000円' },
    ],
  },
  delta: {
    layout: 'delta',
    heading: 'どう変えるか',
    rows: [
      { label: 'stgのSweep', before: '試験中だけ手で付ける', after: 'CDKで常設', change: true },
      { label: '割り振り', before: 'take_next_work', after: '変えない', change: false },
      { label: '付け外し', before: '手で付ける運用', after: '11/24に消えた', change: 'warn' },
    ],
  },
  contrast: {
    layout: 'contrast',
    heading: '違いはSweepの有無だけ',
    left: { label: 'Sweepなし', steps: ['Wが降りる', { label: '誰も起こさない', style: 'dashed' }, { label: '8時間 停止', style: 'warn' }] },
    right: { label: 'Sweepあり', steps: ['Wが降りる', 'SweepがCを呼ぶ', { label: '新しいWが続ける', style: 'sol' }], note: '03:34 → 03:34:58 起動' },
  },
  options: {
    layout: 'options',
    heading: '直し方を3案で比べる',
    options: [
      { title: '案1 いまの形', pick: 'おすすめ', nodes: [{ label: 'C', tone: 'sol', edge: 'RunTask' }, { label: 'W', tone: 'hi' }], side: { of: 2, label: 'Q', shape: 'store', edge: '取りに行く' }, verdict: '費用ほぼ0円', good: true },
      { title: '案2 毎回起動', nodes: [{ label: 'C', tone: 'sol', edge: 'ジョブ指定' }, { label: 'W', tone: 'hi', note: '20件で終了' }], verdict: '20件ごとに起動' },
      { title: '案3 常駐', nodes: [{ label: 'C', tone: 'sol' }, { label: '指示箱', shape: 'store' }, { label: 'W（常駐）', tone: 'hi' }], verdict: '1本 月13,000円' },
    ],
  },
};
