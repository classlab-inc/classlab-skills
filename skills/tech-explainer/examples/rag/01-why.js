// 場面 01 なぜ探すのか。AI だけだと社内のことは作り話になる → 資料を探して渡す＝RAG
// 配置: 上の段に 聞く人 → 質問 → AI → 答え、AI の下に社内の資料（はじめは線でつながっていない）
SCENES.push({
  no: 1,
  title: 'なぜ、資料を探すのか',
  mark: '資料を探す',
  subtitle: 'AI は、社内の資料を読んでいない',
  nodes: [
    { id: 'ask', kind: 'person', x: 100, y: 300, w: 200, h: 200, label: 'エンジニア' },
    { id: 'q', kind: 'bubble', tail: 'left', x: 350, y: 320, w: 560, h: 160, label: 'LLM の利用量のアラートは\n何％で送る？', size: 32 },
    { id: 'ai', kind: 'ai', x: 1010, y: 300, w: 280, h: 200, label: 'AI（LLM）' },
    { id: 'ans', kind: 'bubble', tail: 'left', x: 1390, y: 320, w: 430, h: 160, label: 'たぶん\n80％です', size: 36 },
    {
      id: 'doc', kind: 'doc', x: 860, y: 570, w: 580, h: 200, label: '社内の資料', icon: 'doc',
      lines: [
        { id: 'd1', text: 'LLM の利用量のアラート' },
        { id: 'd2', text: 'しきい値の既定は 90％' },
      ],
    },
  ],
  edges: [
    { id: 'e1', from: 'q', to: 'ai' },
    { id: 'e2', from: 'ai', to: 'ans' },
    { id: 'e3', from: 'doc', to: 'ai', hidden: true },
  ],
  steps: [
    { caption: 'まずは、社内のことを AI にそのまま聞いてみます' },
    {
      caption: 'AI は社内の資料を読んでいません。\nだから、もっともらしい数字を作ってしまいます',
      set: { ask: 'done', q: 'done', e1: 'active', ai: 'active', e2: 'active', ans: 'problem' },
      badges: [{ on: 'doc', text: '読んでいない', pos: 'top' }],
      status: { text: '作り話', tone: 'light' },
    },
    {
      caption: 'では、資料を全部渡せばいいのでは？\nSalesforce のリポジトリだけで、かたまりは約 9 万個あります',
      dur: 8,
      set: { ai: 'next', ans: 'dim', doc: 'active', d1: 'active', d2: 'active', e3: 'problem' },
      label: { doc: '全部の資料' },
      badges: [{ on: 'doc', text: 'かたまり 約 9 万個', tone: 'lime', pos: 'bottom' }],
      status: { text: '全部渡す？', tone: 'light' },
    },
    {
      caption: 'AI が一度に読める量には上限があります。\n入ったとしても高くて遅く、関係ない文に引っ張られます',
      dur: 8,
      badges: [
        { on: 'ai', text: '上限があって入らない', tone: 'dark', pos: 'top' },
        { on: 'e3', text: '高くて遅い', tone: 'light', pos: 'right' },
        { on: 'doc', text: '関係ない文に引っ張られる', tone: 'light', pos: 'right' },
      ],
      status: { text: '全部は無理', tone: 'light' },
    },
    {
      caption: 'そこで、先に資料を探して、質問と一緒に渡します。\nこれが RAG です',
      dur: 7.5,
      set: { e1: 'done', e2: 'active', doc: 'active', d2: 'active', e3: 'active', ai: 'active', ans: 'done' },
      label: { ans: '90％で\n送ります', doc: '社内の資料' },
      badges: [{ on: 'e3', text: '必要な所だけ探して渡す', tone: 'lime' }],
      status: { text: 'RAG', tone: 'lime' },
      band: { text: '探して・足して・答える ＝ RAG', mark: 'RAG' },
    },
  ],
});
