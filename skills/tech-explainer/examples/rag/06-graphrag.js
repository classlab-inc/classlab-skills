// 場面 06 GraphRAG。1 つの例を最後まで追う。
// 左＝資料 3 つ、中央＝グラフ（点と線。配置は固定）、右＝文脈の枠と AI。
// 質問「しきい値を変えたら、どこに影響する？」→ 起点の点 → 線を 2 歩たどる（関係ない点は外れる）→ 部分のグラフを文にして渡す → 答え
SCENES.push({
  no: 6,
  title: 'GraphRAG：つながりをたどる',
  mark: 'つながり',
  subtitle: 'ものとものの関係を線にして、線をたどって集める',
  nodes: [
    { id: 'q', kind: 'box', x: 100, y: 262, w: 1740, h: 80, icon: 'question', layout: 'row', label: '質問：アラートのしきい値を変えたら、どこに影響する？', size: 30 },

    // 資料 3 つ
    { id: 's1', kind: 'box', x: 100, y: 430, w: 330, h: 100, icon: 'doc', layout: 'row', label: '設計メモ', sub: '設定の話だけ', size: 26, subSize: 24 },
    { id: 's2', kind: 'box', x: 100, y: 560, w: 330, h: 100, icon: 'doc', layout: 'row', label: '判定のコード', sub: '判定の話だけ', size: 26, subSize: 24 },
    { id: 's3', kind: 'box', x: 100, y: 690, w: 330, h: 100, icon: 'doc', layout: 'row', label: '運用の手順書', sub: '知らせの話だけ', size: 26, subSize: 24 },

    // グラフの点（2〜3 で出す）。ステージいっぱいに 4 列 × 3 段
    { id: 'ncr', kind: 'box', x: 100, y: 410, w: 320, h: 110, label: '使用量を取る', sub: '10 分ごと・pg_cron', size: 28, subSize: 24, hidden: true },
    { id: 'njd', kind: 'box', x: 570, y: 410, w: 320, h: 110, label: '判定の処理', size: 30, hidden: true },
    { id: 'nth', kind: 'box', x: 1040, y: 410, w: 320, h: 110, label: 'しきい値の設定', sub: 'アカウントごと', size: 28, subSize: 24, hidden: true },
    { id: 'nui', kind: 'box', x: 1510, y: 410, w: 320, h: 110, label: 'アカウントの画面', size: 28, hidden: true },
    { id: 'nsf', kind: 'box', x: 100, y: 600, w: 320, h: 80, label: 'シフトの画面', size: 28, hidden: true },
    { id: 'nsl', kind: 'box', x: 570, y: 600, w: 320, h: 80, label: 'Slack の知らせ', size: 28, hidden: true },
    { id: 'ndm', kind: 'box', x: 1040, y: 600, w: 320, h: 80, label: '設計メモ', size: 28, hidden: true },
    { id: 'nnp', kind: 'box', x: 100, y: 770, w: 320, h: 80, label: '日報', size: 28, hidden: true },

    // 文脈の枠と AI と答え（6〜7）
    {
      id: 'ctx', kind: 'doc', x: 100, y: 480, w: 1000, h: 340, label: 'AI に渡す文脈', icon: 'para', lineSize: 28, hidden: true,
      lines: [
        { id: 'x1', text: '判定が しきい値を使う' },
        { id: 'x2', text: 'cron が 判定を呼ぶ' },
        { id: 'x3', text: '判定が Slack の知らせを送る' },
        { id: 'x4', text: '画面が しきい値を使う' },
      ],
    },
    { id: 'ai', kind: 'ai', x: 1240, y: 755, w: 600, h: 100, layout: 'row', label: 'AI', size: 32 },
    { id: 'ans', kind: 'bubble', tail: 'right', x: 100, y: 740, w: 1000, h: 130, label: 'しきい値を変えると、判定の処理が変わり、\nSlack の知らせに影響します', size: 28, hidden: true },

    {
      id: 'dev', kind: 'doc', x: 100, y: 390, w: 1740, h: 230, label: 'portal では', icon: 'folder', lineSize: 26, hidden: true,
      lines: [
        { id: 'dv1', text: 'つながり：関数の呼び出しと、資料がどの実装を説明しているか（search_edges）を持っている' },
        { id: 'dv2', text: '返し方：検索の各件に、1〜2 歩分のつながりを付けて返す' },
        { id: 'dv3', text: '本式ではない：資料から「もの」を取り出して作るところは、まだ入っていない' },
      ],
    },
  ],
  edges: [
    { id: 'es', from: 's3', to: 'ai', fromSide: 'r', toSide: 'l', fromShift: 40, toShift: -25 },
    { id: 'ecj', from: 'ncr', to: 'njd', label: '呼ぶ', hidden: true },
    { id: 'ejt', from: 'njd', to: 'nth', label: '使う', hidden: true },
    { id: 'ejs', from: 'njd', to: 'nsl', label: '送る', hidden: true },
    { id: 'eut', from: 'nui', to: 'nth', fromSide: 'l', toSide: 'r', label: '使う', hidden: true },
    { id: 'efn', from: 'nsf', to: 'nnp', label: '使う', hidden: true },
    { id: 'edm', from: 'ndm', to: 'nsl', fromSide: 'l', toSide: 'r', label: '説明する', hidden: true },
    { id: 'eq', from: 'q', to: 'nth', fromSide: 'b', toSide: 't', fromShift: 230, hidden: true },
    { id: 'eci', from: 'ctx', to: 'ai', fromSide: 'r', toSide: 'l', hidden: true },
    { id: 'eia', from: 'ai', to: 'ans', fromSide: 'l', toSide: 'r', hidden: true },
  ],
  steps: [
    {
      caption: '今度は影響を聞きます。答えは 1 か所に書いてありません。\nあちこちのつながりの中にあります',
      dur: 8,
      set: { q: 'done', s1: 'next', s2: 'next', s3: 'next', es: 'done', ai: 'next' },
      badges: [
        { on: 'es', text: '3 件だけ渡す', tone: 'light', pos: 'above' },
        { on: 'ai', text: '3 件は別々。つなげられない', tone: 'light', pos: 'top' },
      ],
      status: { text: '一部ずつ', tone: 'light' },
    },
    {
      caption: 'GraphRAG では、準備で資料から「もの」を\n取り出して、点にします',
      dur: 7,
      set: {
        es: 'hide', ai: 'hide', s1: 'hide', s2: 'hide', s3: 'hide',
        ncr: 'next', njd: 'next', nth: 'next', nsf: 'next', nsl: 'next', nui: 'next', nnp: 'next', ndm: 'next',
      },
      delay: { nth: 0, njd: 0.3, ncr: 0.6, nsl: 0.9, nui: 1.2, ndm: 1.5, nsf: 1.8, nnp: 2.1 },
      badges: [{ on: 'njd', text: 'もの = 点', tone: 'lime', pos: 'top' }],
      status: { text: '点にする', tone: 'lime' },
    },
    {
      caption: 'ものとものの関係を、呼ぶ・使う・説明する、\nといった線にします',
      dur: 7,
      set: { ecj: 'active', ejt: 'active', ejs: 'active', eut: 'active', efn: 'active', edm: 'active' },
      delay: { ejt: 0, ecj: 0.4, ejs: 0.8, eut: 1.2, edm: 1.6, efn: 2 },
      status: { text: '線にする', tone: 'lime' },
    },
    {
      caption: '質問が来たら、質問に出てくるものを起点にします',
      dur: 6,
      set: {
        ecj: 'done', ejt: 'done', ejs: 'done', eut: 'done', efn: 'done', edm: 'done',
        q: 'done', eq: 'active', nth: 'active',
      },
      delay: { eq: 0, nth: 0.5 },
      badges: [{ on: 'nth', text: '起点', tone: 'lime', pos: 'bottom' }],
      status: { text: '起点を決める', tone: 'lime' },
    },
    {
      caption: '起点から線をたどって、つながったものを集めます。\n関係のないものは外れます',
      dur: 8,
      set: {
        eq: 'done', nth: 'done',
        ejt: 'active', njd: 'active', eut: 'active', nui: 'active',
        ecj: 'active', ncr: 'active', ejs: 'active', nsl: 'active',
        nsf: 'dim', nnp: 'dim', efn: 'dim', ndm: 'dim', edm: 'dim',
      },
      delay: { ejt: 0, eut: 0, njd: 0.4, nui: 0.4, ecj: 1.2, ejs: 1.2, ncr: 1.6, nsl: 1.6, nsf: 2.4, nnp: 2.4, efn: 2.4, ndm: 2.4, edm: 2.4 },
      badges: [
        { on: 'njd', text: '1 歩', tone: 'lime', pos: 'top' },
        { on: 'nsl', text: '2 歩', tone: 'lime', pos: 'bottom' },
        { on: 'ncr', text: '2 歩', tone: 'lime', pos: 'top' },
        { on: 'nsf', text: '外れる', tone: 'light', pos: 'tr' },
      ],
      status: { text: '2 歩たどる', tone: 'lime' },
    },
    {
      caption: '集めた点と線を、「A が B を呼ぶ」という文にして\nAI に渡します',
      dur: 8,
      set: {
        ncr: 'hide', njd: 'hide', nth: 'hide', nui: 'hide', nsl: 'hide', nsf: 'hide', nnp: 'hide', ndm: 'hide',
        ecj: 'hide', ejt: 'hide', ejs: 'hide', eut: 'hide', efn: 'hide', edm: 'hide', eq: 'hide',
        ctx: 'active', x1: 'active', x2: 'active', x3: 'active', x4: 'active',
        eci: 'active', ai: 'show+active',
      },
      delay: { ctx: 0, x1: 0.4, x2: 0.8, x3: 1.2, x4: 1.6, eci: 2.2, ai: 2.6 },
      status: { text: '文にして渡す', tone: 'lime' },
    },
    {
      caption: 'AI は、つながりの順に影響を答えられます',
      dur: 7,
      set: {
        ctx: 'hide', eci: 'hide', ai: 'done', eia: 'active', ans: 'active',
        nth: 'show+done', njd: 'show+done', nsl: 'show+done', ejt: 'show+done', ejs: 'show+done',
      },
      delay: { nth: 0.2, ejt: 0.5, njd: 0.8, ejs: 1.1, nsl: 1.4, ans: 2, eia: 2 },
      badges: [
        { on: 'nth', text: '1', tone: 'lime', pos: 'top' },
        { on: 'njd', text: '2', tone: 'lime', pos: 'top' },
        { on: 'nsl', text: '3', tone: 'lime', pos: 'bottom' },
      ],
      status: { text: '道筋で答える', tone: 'lime' },
    },
    {
      caption: 'portal は、関数の呼び出しと、資料がどの実装を説明しているかの\nつながりを持っています。検索の各件に 1〜2 歩分を付けて返します',
      dur: 10,
      set: {
        q: 'hide', s1: 'hide', s2: 'hide', s3: 'hide', ai: 'hide', ans: 'hide', eia: 'hide', eci: 'hide', eq: 'hide', es: 'hide',
        ncr: 'hide', njd: 'hide', nth: 'hide', nsf: 'hide', nsl: 'hide', nui: 'hide', nnp: 'hide', ndm: 'hide',
        ecj: 'hide', ejt: 'hide', ejs: 'hide', eut: 'hide', efn: 'hide', edm: 'hide',
        dev: 'active', dv1: 'next', dv2: 'active', dv3: 'next',
      },
      status: { text: 'portal では', tone: 'dark' },
      band: { text: 'portal：本式ではないが、各件に 1〜2 歩分のつながりを付ける', mark: '1〜2 歩分' },
    },
  ],
});
