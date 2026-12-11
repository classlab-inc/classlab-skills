// 図の型（lib/layouts/visual.mjs）のサンプル。layouts.test.mjs の SAMPLES にも入れる。
// 中身は ClassLab. のライフライン事業（引越しのときの電気・ガス・水道・ネットの申込の代行）に寄せた架空の例。
// スイムレーンと DFD は、2026-12-03 に custom で描いて 1 回目から指定どおりになった新人ロープレ研修の図を雛形にした。

export const VISUAL_SAMPLES = {
  swimlane: {
    layout: 'swimlane',
    heading: '申込の受付（いま）',
    variant: 'asis',
    lanes: ['不動産会社', 'コールセンター', '事務'],
    dataLane: 'CRM',
    nodes: [
      { id: 'fax', label: '申込書をFAX', lane: '不動産会社', col: 1, type: 'start' },
      { id: 'call', label: '入居者へ架電', lane: 'コールセンター', col: 2 },
      { id: 'ok', label: 'つながった？', lane: 'コールセンター', col: 3, type: 'decision' },
      { id: 'apply', label: '電力会社へ申込', lane: '事務', col: 4, changed: true },
      { id: 'log', label: '申込記録', lane: 'CRM', col: 4, type: 'data' },
      { id: 'done', label: '完了を連絡', lane: '事務', col: 5, type: 'end' },
    ],
    edges: [
      { from: 'fax', to: 'call' },
      { from: 'call', to: 'ok' },
      { from: 'ok', to: 'apply', label: 'はい' },
      { from: 'ok', to: 'call', label: 'いいえ', route: 'above' },
      { from: 'apply', to: 'log' },
      { from: 'apply', to: 'done' },
    ],
  },
  dfd: {
    layout: 'dfd',
    heading: '申込代行の文脈図',
    level: 0,
    processes: [{ id: '0', label: '申込代行' }],
    externals: ['不動産会社', '入居者', '電力会社', 'ガス会社'],
    flows: [
      { from: '不動産会社', to: '0', label: '入居者の情報' },
      { from: '0', to: '入居者', label: '確認の電話' },
      { from: '入居者', to: '0', label: '希望の会社' },
      { from: '0', to: '電力会社', label: '電気の申込' },
      { from: '0', to: 'ガス会社', label: '開栓の予約' },
    ],
  },
  overview: {
    layout: 'overview',
    heading: '申込から開通までの全体像',
    groups: [
      { label: '受付', steps: [{ label: '申込書を受取', who: '不動産会社' }, { label: '入力', who: '事務' }] },
      { label: '確認', steps: [{ label: '入居者へ架電', who: 'CC' }, { label: '希望を確認', who: 'CC' }] },
      { label: '申込', steps: [{ label: '各社へ申込', who: '事務', url: 'https://example.com/manual/apply' }, { label: '完了を連絡', who: '事務' }] },
    ],
  },
  gitgraph: {
    layout: 'gitgraph',
    heading: '申込画面の改修の流れ',
    branches: [{ name: 'main' }, { name: 'feature/form', tone: 'sol' }],
    events: [
      { type: 'commit', branch: 'main', label: '現行' },
      { type: 'branch', branch: 'feature/form', from: 'main' },
      { type: 'commit', branch: 'feature/form', label: '入力欄' },
      { type: 'commit', branch: 'feature/form', label: '確認画面' },
      { type: 'merge', branch: 'main', from: 'feature/form' },
      { type: 'tag', branch: 'main', label: 'v2.1' },
    ],
    notes: [{ at: 4, text: 'CI合格' }, { at: 5, text: 'レビュー承認' }],
  },
  erd: {
    layout: 'erd',
    heading: '申込のデータ',
    entities: [
      { name: '入居者', columns: ['id', '氏名', '電話'] },
      { name: '申込', columns: ['id', '入居者id', '入居日'] },
      { name: '申込先', columns: ['申込id', '会社', '状態'], change: 'new' },
    ],
    relations: [
      { from: '入居者', to: '申込', card: '1:N' },
      { from: '申込', to: '申込先', card: '1:N', label: '会社ごと' },
    ],
  },
  hierarchy: {
    layout: 'hierarchy',
    heading: 'ライフライン事業の体制',
    root: 'ライフライン事業',
    children: [
      { label: '営業', children: ['不動産会社', '管理会社'] },
      { label: 'コールセンター', children: ['架電', '受電'] },
      { label: '事務', children: ['申込', '請求'] },
    ],
  },
  journey: {
    layout: 'journey',
    heading: '入居者の体験',
    stages: ['物件を契約', '電話を受ける', '会社を選ぶ', '開通'],
    rows: [
      { label: 'すること', cells: ['申込書に記入', '本人確認', '希望を伝える', '使い始める'] },
      { label: '困りごと', cells: ['', '知らない番号', '違いが不明', ''] },
    ],
    highlight: 3,
    urls: ['', '', 'https://example.com/compare', ''],
  },
  screen: {
    layout: 'screen',
    heading: '申込の一覧画面',
    device: 'browser',
    areas: [
      { label: '上の帯', pos: 'header', kind: 'nav' },
      { label: '絞り込み', pos: 'left', kind: 'form' },
      { label: '一覧', pos: 'main', kind: 'table' },
    ],
    callouts: [
      { n: 1, text: '状態で絞り込む', area: '絞り込み' },
      { n: 2, text: '行を押すと詳細', area: '一覧' },
    ],
  },
};
