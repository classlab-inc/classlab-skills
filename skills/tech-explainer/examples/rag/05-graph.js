// 場面 05 グラフとは。上の段＝資料の文 → 取り出す → 3 つ組、下の段＝3 つ組がつながっていくグラフ。
// 1 文 → 3 つ組 → 点と線 → 文を増やすと網（グラフ）→ 1 歩・2 歩たどる → ベクトルでは届かない理由 → portal は規則で作る
// 例の関係は portal の実際の流れ（10 分ごとの取得 → 判定 → Slack の知らせ、しきい値はアカウントの画面で変える）。近さの数は見せ方のための例

SCENES.push({
  no: 5,
  title: 'グラフとは：文を点と線にする',
  mark: '点と線',
  subtitle: '「何が・どうする・何を」を取り出してつなぐ',
  nodes: [
    // ---- 上の段: 文 → 取り出す → 3 つ組
    {
      id: 'src', kind: 'doc', x: 100, y: 262, w: 780, h: 300, label: '資料の文', icon: 'doc', lineSize: 24,
      lines: [
        { id: 'g1', text: '判定の処理は、しきい値の設定を使う。' },
        { id: 'g2', text: '10 分ごとの取得は、判定の処理を呼ぶ。', hidden: true },
        { id: 'g3', text: '判定の処理は、Slack の知らせを送る。', hidden: true },
        { id: 'g4', text: 'アカウントの画面で、しきい値の設定を変える。', hidden: true },
      ],
    },
    { id: 'ext', kind: 'ai', x: 950, y: 322, w: 280, h: 180, label: '取り出す', sub: 'ふつうは AI', size: 30 },
    {
      id: 'tri', kind: 'doc', x: 1290, y: 262, w: 550, h: 300, label: '3 つ組', icon: 'para', lineSize: 24, hidden: true,
      lines: [
        { id: 'q1', text: '（判定の処理, 使う, しきい値の設定）' },
        { id: 'q2', text: '（10 分ごとの取得, 呼ぶ, 判定の処理）', hidden: true },
        { id: 'q3', text: '（判定の処理, 送る, Slack の知らせ）', hidden: true },
        { id: 'q4', text: '（アカウントの画面, 変える, しきい値）', hidden: true },
      ],
    },

    // ---- 下の段: グラフ
    { id: 'n3', kind: 'box', x: 100, y: 596, w: 300, h: 80, label: '10 分ごとの取得', size: 28, hidden: true },
    { id: 'n1', kind: 'box', x: 540, y: 596, w: 300, h: 80, label: '判定の処理', size: 28, hidden: true },
    { id: 'n2', kind: 'box', x: 980, y: 596, w: 300, h: 80, label: 'しきい値の設定', size: 28, hidden: true },
    { id: 'n5', kind: 'box', x: 1420, y: 596, w: 320, h: 80, label: 'アカウントの画面', size: 28, hidden: true },
    { id: 'n4', kind: 'box', x: 540, y: 726, w: 300, h: 66, label: 'Slack の知らせ', size: 28, hidden: true },
    { id: 'n6', kind: 'box', x: 1420, y: 726, w: 320, h: 66, label: 'シフトの画面', size: 28, hidden: true },
  ],
  edges: [
    { id: 'a1', from: 'src', to: 'ext' },
    { id: 'a2', from: 'ext', to: 'tri', hidden: true },
    { id: 'g12', from: 'n1', to: 'n2', label: '使う', hidden: true },
    { id: 'g31', from: 'n3', to: 'n1', label: '呼ぶ', hidden: true },
    { id: 'g14', from: 'n1', to: 'n4', label: '送る', hidden: true },
    { id: 'g52', from: 'n5', to: 'n2', label: '変える', hidden: true },
  ],
  steps: [
    { caption: 'GraphRAG の「グラフ」とは何かを、\n資料の文から作って見ていきます' },
    {
      caption: 'ここに、資料の 1 文があります',
      dur: 3.5,
      set: { src: 'active', g1: 'active' },
    },
    {
      caption: '文から「何が・どうする・何を」を取り出します。\nこれを 3 つ組と呼びます。ふつうは AI に読ませます',
      dur: 8,
      set: { src: 'done', g1: 'done', a1: 'active', ext: 'active', a2: 'active', tri: 'active', q1: 'active' },
      status: { text: '3 つ組', tone: 'lime' },
    },
    {
      caption: '「何が」と「何を」が点に、\n「どうする」が線になります',
      dur: 5.5,
      set: { a1: 'done', ext: 'done', a2: 'done', tri: 'done', q1: 'done', n1: 'active', n2: 'active', g12: 'active' },
      status: { text: '点と線', tone: 'lime' },
    },
    {
      caption: '文を増やすと、同じ「もの」のところで点がつながり、\n1 枚の網になります。これがグラフです',
      dur: 8,
      set: {
        g2: 'done', g3: 'done', g4: 'done', q2: 'done', q3: 'done', q4: 'done',
        n1: 'done', n2: 'done', g12: 'done', n3: 'done', n4: 'done', n5: 'done', n6: 'done', g31: 'done', g14: 'done', g52: 'done',
      },
      delay: { n3: 0, g31: 0.2, n4: 0.5, g14: 0.7, n5: 1.0, g52: 1.2, n6: 1.5 },
      status: { text: 'グラフ', tone: 'lime' },
    },
    {
      caption: '「しきい値の設定」から線を 1 歩たどると、\n判定の処理と、アカウントの画面に着きます',
      dur: 7,
      set: { src: 'hide', tri: 'hide', ext: 'hide', a1: 'hide', a2: 'hide', n2: 'active', g12: 'active', n1: 'active', g52: 'active', n5: 'active' },
      badges: [{ on: 'n2', text: '起点', tone: 'dark', pos: 'top' }, { on: 'n1', text: '1 歩', pos: 'top' }, { on: 'n5', text: '1 歩', pos: 'top' }],
      status: { text: '1 歩', tone: 'light' },
    },
    {
      caption: 'もう 1 歩たどると、10 分ごとの取得と Slack の知らせ。\nシフトの画面には、どの線でも届きません',
      dur: 8,
      set: { g31: 'active', n3: 'active', g14: 'active', n4: 'active', n6: 'dim' },
      badges: [{ on: 'n2', text: '起点', tone: 'dark', pos: 'top' }, { on: 'n3', text: '2 歩', pos: 'top' }, { on: 'n4', text: '2 歩', pos: 'right' }],
      status: { text: '2 歩', tone: 'lime' },
    },
    {
      caption: 'ベクトルで探すと、近いのは「しきい値」が出てくる文だけ。\nSlack の知らせの文まではたどり着けません',
      dur: 8.5,
      set: { src: 'active', tri: 'show+dim', ext: 'show+dim', a1: 'show+dim', a2: 'show+dim', g1: 'active', g4: 'active', g2: 'dim', g3: 'dim', n1: 'done', n2: 'done', n3: 'done', n4: 'done', n5: 'done', g12: 'done', g31: 'done', g14: 'done', g52: 'done' },
      badges: [
        { on: 'g1', text: '0.58', tone: 'light' }, { on: 'g4', text: '0.52', tone: 'light' },
        { on: 'g2', text: '0.31', tone: 'light' }, { on: 'g3', text: '0.24', tone: 'light' },
      ],
      status: { text: '質問：どこに影響する？', tone: 'light' },
    },
    {
      caption: 'portal のつながりは AI に取り出させず、コードの\n呼び出しの解析と、資料に書いた関数名から作っています',
      dur: 8.5,
      set: { src: 'done', g1: 'done', g4: 'done', g2: 'done', g3: 'done' },
      status: { text: 'portal では', tone: 'dark' },
      band: { text: 'portal：つながりは規則で作る（呼び出しの解析＋資料の関数名）', mark: '規則で作る' },
    },
  ],
});
