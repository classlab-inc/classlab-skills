// 雛形: ライフライン申込（不動産会社からの FAX → 受付・台帳入力 → 各社へ申込）の いま／AI 導入後。
// これを複製して、title・rows・flows・nodes・edges・plans・captions を業務に合わせて書き換える。
// 項目の意味は reference/scenario-spec.md、見せ方の決まりは reference/visual-grammar.md。

// 人の手順の短い書き方: S(場所, 吹き出しの文, [最短秒, 最長秒], { screens: 開く画面の数 })
const S = (at, label, t, extra = {}) => ({ staff: at, label, t, ...extra });

const SCENARIO = {
  title: 'ライフライン申込 — 受付から各社申込まで',
  note: '※動き・時間はイメージ（実測ではない）',
  legend: [
    { who: true, text: '担当者（作業中は吹き出し）' },
    { color: '#f5a524', text: '人が運ぶ情報' },
    { color: '#22d3ee', text: 'AI・システムで流れる情報' },
    { color: '#f87171', text: '不備・差し戻し' },
  ],

  // 行＝担い手（上から順）。5 行 × 90px が標準。6 行なら rowH: 78
  rows: [
    { id: 'party', label: '相手側', sub: '不動産会社・入居者', color: '#8b949e' },
    { id: 'staff', label: '担当者', sub: '受付 1 名', color: '#f5a524' },
    { id: 'auto',  label: 'AI', sub: '読み取り・判定', color: '#a78bfa' },
    { id: 'data',  label: 'データ', sub: '台帳・紙', color: '#60a5fa' },
    { id: 'ext',   label: '各社', sub: '電気・ガス・水道', color: '#34d399' },
  ],
  // 業務＝何が、どのくらいの間隔で届くか（画面上の秒）
  flows: [
    { id: 'apply',   label: '申込',   color: '#f5a524', every: 2.4, offset: 0.3 },
    { id: 'inquiry', label: '問合せ', color: '#60a5fa', every: 6.0, offset: 2.0 },
  ],
  walk: { corridorRow: 'auto', corridorOffset: 16 },

  cols: [
    {
      id: 'asis', left: 144, width: 556, badge: 'As-Is', title: 'いま', color: '#f5a524', seed: 7,
      flySpeed: 220, walkSpeed: 520,
      agents: [{ name: '受付' }],
      empty: [{ row: 'auto', x: 330, dy: -24, text: 'AI なし（人が全部まわる）' }],
      nodes: [
        { id: 'realtor', row: 'party', x: 330, w: 140, h: 54, label: '不動産会社', sub: '申込書を FAX', kind: 'source', icon: 'building' },
        { id: 'tenant',  row: 'party', x: 485, w: 110, h: 54, label: '入居者', sub: '電話で問合せ', kind: 'source', icon: 'home' },
        { id: 'desk',    row: 'staff', x: 125, w: 230, h: 64, label: '受付の机', kind: 'desk', icon: 'desk' },
        { id: 'x_ledger', row: 'data', x: 120, w: 70, h: 54, kind: 'tile', label: '申込台帳' },
        { id: 'x_fax',    row: 'data', x: 200, w: 70, h: 54, kind: 'tile', label: 'FAX の控え', paper: true },
        { id: 'sites',   row: 'ext', x: 300, w: 220, h: 60, label: '各社の申込 Web', kind: 'store', icon: 'monitor', chips: ['電気', 'ガス', '水道'] },
      ],
      edges: [
        { from: 'realtor', to: 'desk', fromSide: 'b', toSide: 'r', toDx: -14, label: 'FAX', labelPos: [338, 104], anchor: 'start' },
        { from: 'desk', to: 'realtor', fromSide: 't', toSide: 'l', fromDx: 75, label: '不備の確認', labelPos: [196, 40], anchor: 'end' },
        { from: 'tenant', to: 'desk', fromSide: 'b', toSide: 'r', fromDx: -12, label: '電話', labelPos: [463, 104], anchor: 'end' },
        { from: 'desk', to: 'tenant', fromSide: 'r', toSide: 'b', fromDx: 14, toDx: 12, label: '回答', labelPos: [505, 104], anchor: 'start' },
      ],
      plans: {
        apply: [
          { fly: 'realtor>desk' },
          S('desk', 'FAX を読む', [0.3, 0.4]),
          S('x_ledger', '申込台帳に入力', [0.3, 0.4]),
          { error: 0.1, at: 'x_ledger', popup: '記入漏れ → 不動産会社に確認', steps: [
            S('desk', '不動産会社に電話で確認', [0.3, 0.4]),
            S('x_ledger', '台帳を直す', [0.2, 0.3]),
          ] },
          S('sites', '電気・ガス・水道の Web で申込', [0.8, 1.0], { screens: 3 }),
          S('x_fax', 'FAX を綴じる', [0.15, 0.2]),
          { done: 'x_fax' },
        ],
        inquiry: [
          { fly: 'tenant>desk' },
          S('desk', '電話で用件を聞く', [0.15, 0.2]),
          S('x_ledger', '台帳で状況を探す', [0.2, 0.3]),
          S('x_fax', 'FAX の控えを探す', [0.2, 0.3]),
          S('desk', '回答の電話', [0.15, 0.2]),
          { fly: 'desk>tenant' },
          { done: 'tenant' },
        ],
      },
    },
    {
      id: 'tobe', left: 712, width: 552, badge: 'To-Be', title: 'AI 導入後', color: '#22d3ee', seed: 11,
      flySpeed: 520, walkSpeed: 520,
      agents: [{ name: '受付' }],
      nodes: [
        { id: 'realtor', row: 'party', x: 330, w: 140, h: 54, label: '不動産会社', sub: 'FAX（今までどおり）', kind: 'source', icon: 'building' },
        { id: 'tenant',  row: 'party', x: 485, w: 110, h: 54, label: '入居者', sub: '電話で問合せ', kind: 'source', icon: 'home' },
        { id: 'desk',    row: 'staff', x: 125, w: 230, h: 64, label: '受付の机（Salesforce 1 画面）', kind: 'desk', icon: 'desk' },
        { id: 'ai',      row: 'auto', x: 252, w: 172, h: 56, label: 'FAX 受信・AI-OCR', kind: 'ai', icon: 'spark', cap: 12, chips: ['受信', '読取', '抽出', '確信度'] },
        { id: 'sf',      row: 'data', x: 240, w: 420, h: 58, label: 'Salesforce — 台帳も控えもここに集約', kind: 'hub', icon: 'cloud', cap: 40,
          chips: [{ id: 'h_apply', label: '申込' }, { id: 'h_status', label: '進捗' }, { id: 'h_hist', label: '履歴', mail: true }] },
        { id: 'sites',   row: 'ext', x: 300, w: 160, h: 54, label: '各社へ申込', sub: 'API・RPA', kind: 'system', icon: 'monitor' },
      ],
      edges: [
        { from: 'realtor', to: 'ai', fromSide: 'b', toSide: 't', toDx: 58, label: 'FAX は Salesforce が受信', labelPos: [336, 170], anchor: 'start' },
        { from: 'ai', to: 'sf', fromSide: 'b', toSide: 't', toDx: 12, label: '確認待ちで登録', labelPos: [245, 278], anchor: 'end' },
        { from: 'sf', to: 'desk', fromSide: 't', toSide: 'b', fromDx: -145, toDx: -30, kind: 'exception', label: '要るものだけ', labelPos: [101, 210], anchor: 'start' },
        { from: 'desk', to: 'sf', fromSide: 'b', toSide: 't', fromDx: -70, toDx: -185 },
        { from: 'sf', to: 'sites', fromSide: 'b', toSide: 't', fromDx: 60, label: '自動で各社へ' },
        { from: 'tenant', to: 'desk', fromSide: 'b', toSide: 'r', fromDx: -12, label: '電話', labelPos: [463, 104], anchor: 'end' },
        { from: 'desk', to: 'tenant', fromSide: 'r', toSide: 'b', fromDx: 14, toDx: 12, label: '回答', labelPos: [505, 104], anchor: 'start' },
      ],
      plans: {
        apply: [
          { fly: 'realtor>ai' },
          { sys: 'ai', t: [0.45, 0.6] },
          { fly: 'ai>sf' },
          { sys: 'sf', t: [0.12, 0.18], chips: ['h_apply'] },
          { branch: 0.15, at: 'sf', popup: '確信度 中・低 → 受付が確認', steps: [
            { fly: 'sf>desk' },
            S('desk', '確信度 中・低の項目を確認', [0.3, 0.4]),
            { fly: 'desk>sf' },
            { sys: 'sf', t: [0.1, 0.15], chips: ['h_apply'] },
          ] },
          { fly: 'sf>sites' },
          { done: 'sites', log: ['h_status'] },
        ],
        inquiry: [
          { fly: 'tenant>desk' },
          S('desk', 'Salesforce の 1 画面で答える', [0.3, 0.4]),
          { fly: 'desk>tenant' },
          { done: 'tenant', log: ['h_hist'] },
        ],
      },
    },
  ],

  captions: [
    { key: 'start', at: 0.05, text: '左は受付が FAX を読んで台帳と各社 Web を回る、右は AI が読み取って Salesforce から各社へ' },
    { key: 'a-apply', on: { col: 'asis', flow: 'apply', type: 'complete' }, text: '左：申込 1 件で、台帳に入力 → 各社の Web を 3 つ開いて申込 → FAX を綴じる' },
    { key: 'a-err', on: { col: 'asis', type: 'error' }, text: '左：記入漏れがあると、不動産会社に電話してから台帳を直す' },
    { key: 't-branch', on: { col: 'tobe', type: 'branch' }, text: '右：AI の確信度が中・低のものだけが受付の机に届く' },
    { key: 't-inq', on: { col: 'tobe', flow: 'inquiry', type: 'complete' }, text: '右：受付は机から動かない。問合せは Salesforce の 1 画面で答える' },
    { key: 'a-queue', inbox: { col: 'asis', min: 3 }, text: '左：受付 1 名では追いつかず、未処理が机に積み上がる' },
    { key: 'summary', at: 28, text: ctx => {
      const a = ctx.col('asis'), t = ctx.col('tobe');
      return `人の工数：いま ${a.effort.toFixed(0)} 秒（うち行き来 ${a.walk.toFixed(0)} 秒）／AI 導入後 ${t.effort.toFixed(0)} 秒。いまの ${a.effort > 0 ? Math.round(t.effort / a.effort * 100) : 0}% に`;
    } },
  ],
};
