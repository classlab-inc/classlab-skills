// 図の型 arch（構成図）の見本。portal の画面の流れ（ブラウザ → API → DB）と、LLM の利用量のアラート（pg_cron → API → 取得 ×アカウント → Slack）。
// 元の tech（slidegen）の 37.png と同じ表し方: 入口 2 つが API へ直角の折れ線で合流、取得はアカウントの数だけ動くので束（stack）、
// DB は図の下に横長の円柱（store）を置いて API と取得から真下へ線を下ろす。線の札は線の横の字、英字の名前は等幅（mono）、pg_cron の下に注記（note）。
// 型で並べて（figures）、決まった動き（reveal の only で行ごとに出す・trace の path で札を流す）を使う。
// 型の外に自分の箱（LLM の利用量の API）を足して、型の箱（取得）と直角の折れ線（via）でつなぐ。型のデータの書き方は engine/figures/arch.js の先頭
const ROW1 = ['a.browser', 'a.api', 'a.db', 'a.browser-api', 'a.api-db'];
SCENES.push({
  no: 6,
  title: 'portal の構成と、利用量のアラート',
  mark: '構成',
  subtitle: '型：構成図（arch）',
  figures: [{
    id: 'a', type: 'arch', area: [100, 260, 1720, 620],               // 置き場所（図の下の円柱の分、ステージいっぱいの高さ）
    columns: [
      { label: '入口', nodes: [{ id: 'browser', label: 'ブラウザ', icon: 'browser' }, { id: 'cron', label: 'pg_cron', sub: '毎時', icon: 'clock', note: 'stg は無し' }] },
      { label: '処理', nodes: [{ id: 'api', label: 'API', sub: 'Next.js', mono: true }] },
      { label: '取得', nodes: [{ id: 'usage', label: '取得 ×アカウント', sub: 'fetch-usage', stack: true, mono: true }] },   // アカウントの数だけ動く（束）
      { label: '通知', nodes: [{ id: 'slack', label: 'Slack', sub: '#usage-alert', mono: true }] },
    ],
    edges: [
      { from: 'browser', to: 'api' },                                    // 入口 2 つは API の左の辺の 1/3・2/3 へ、直角の折れ線で合流
      { from: 'cron', to: 'api' },
      { from: 'api', to: 'usage', label: 'invoke' },
      { from: 'usage', to: 'slack', label: '知らせる' },
      { from: 'api', to: 'db', label: '読む', dotted: true },             // 図の下の円柱へ真下に（札は線の右）
      { from: 'usage', to: 'db', label: 'upsert' },                      // 2 行目の reveal の only に線の名前を書いて伸ばす
    ],
    store: { id: 'db', label: 'DB：Supabase', sub: 'usage・accounts', mono: true },   // place は既定の base（図の下の横長の円柱）
  }],
  nodes: [
    // 型の外に自分で足す箱（右の列の下、円柱の横。型の線は隣の列か同じ列の隣・円柱だけなので、ここは自分でつなぐ）
    { id: 'claude', kind: 'box', state: 'plain', x: 1553, y: 745, w: 258, h: 104, label: 'LLM', sub: '利用量の API', hidden: true },
  ],
  // 取得の右の辺（束の手前の箱の真ん中より下）から出て、列のあいだで真下へ折れ、LLM の左の辺へ（横と縦だけの線）
  edges: [{ id: 'toLLM', from: 'a.usage', to: 'claude', via: [[1490, 500], [1490, 797]], hidden: true }],
  steps: [
    {
      caption: 'portal の画面は、API を通ってデータベースを読みます。',
      motion: [{ do: 'reveal', on: 'a', at: 0.3, only: ['a.browser', 'a.api', 'a.db', 'a.head.1', 'a.head.2'] }],
    },
    {
      caption: '画面の質問は、API を通ってデータベースへ届きます。',
      motion: [{ do: 'trace', on: 'a', at: 0.2, path: ['browser', 'api', 'db'] }],   // 円柱へ下りる線は札が横にあるので、アイコンの札で流す
    },
    {
      caption: '利用量のアラートは、pg_cron が毎時に API を起こします。',
      set: Object.fromEntries(ROW1.map(id => [id, 'plain'])),
      // API と DB は出ているので、そこへ入る線は名前で書く
      motion: [{ do: 'reveal', on: 'a', at: 0.2, only: ['a.cron', 'a.cron.note', 'a.cron-api', 'a.usage', 'a.slack', 'a.head.3', 'a.head.4', 'a.usage-db'] }],
    },
    {
      caption: 'アカウントごとに、LLM へ今の利用量を聞きます。',
      set: { 'a.usage': 'active', toLLM: 'plain' },
      motion: [{ do: 'pop', on: 'claude', at: 0.4 }, { do: 'grow', on: 'toLLM', at: 0.7, dur: 0.6 }, { do: 'ripple', on: 'claude', at: 1.4 }],
    },
    {
      caption: '上限に近ければ、Slack へ知らせます。',
      motion: [{ do: 'trace', on: 'a', at: 0.2, path: ['cron', 'api', 'usage', 'slack'] }],
    },
    {
      caption: 'どちらの流れも、同じデータベースを使います。',
      // DB へつながる線だけ光らせる（前のたどりで光った pg_cron → Slack の線は戻す）
      set: { 'a.db': 'active', 'a.api-db': 'active', 'a.usage-db': 'active', 'a.cron-api': 'plain', 'a.api-usage': 'plain', 'a.usage-slack': 'plain', 'a.slack': 'plain' },
      motion: [{ do: 'ripple', on: 'a.db', at: 0.5 }],
    },
  ],
});
