// 場面 04 rerank。1 本の質問を最後まで追う。
// 左＝候補の列（1〜7 位）、中央＝リランカー、右＝並べ直した列と AI。上位 3 件に答えの節（7 位）が入らない → 2 段に分けて 7 位を 1 位へ
const CAND = [
  ['c1', '1 アラートの設計の話'],
  ['c2', '2 しきい値が多い節'],
  ['c3', '3 通知の一覧'],
  ['c4', '4 Slack の通知先の節'],
  ['c5', '5 使用量を取る処理の節'],
  ['c6', '6 週の上限の節'],
  ['c7', '7 アカウントの編集画面の節'],
];
SCENES.push({
  no: 4,
  title: 'rerank：並べ直して、順位を直す',
  mark: '並べ直して',
  subtitle: '答えの節が 7 位にいたら、1 位に引き上げる',
  nodes: [
    { id: 'q', kind: 'box', x: 100, y: 262, w: 1740, h: 80, icon: 'question', layout: 'row', label: '質問：アラートのしきい値は、どこで変える？', size: 30 },
    {
      id: 'cand', kind: 'doc', x: 100, y: 370, w: 460, h: 410, label: '候補（近い順）', icon: 'para', lineSize: 24,
      lines: CAND.map(([id, text]) => ({ id, text })),
    },
    { id: 'ai', kind: 'ai', x: 1580, y: 390, w: 260, h: 130, layout: 'row', label: 'AI', size: 32 },
    { id: 'ans', kind: 'bubble', tail: 'top', x: 1520, y: 580, w: 320, h: 200, label: 'アカウントの詳細の\n［編集］で、アカウント\nごとに 1〜100％で\n変えられます', size: 24, hidden: true },

    // 2: ベクトル（2 つの塔。質問と資料を別々に数にして、最後に比べるだけ）
    { id: 'tq', kind: 'box', x: 100, y: 375, w: 300, h: 110, label: '質問', size: 30, hidden: true },
    { id: 'tm1', kind: 'ai', x: 480, y: 375, w: 260, h: 110, layout: 'row', label: 'モデル', size: 30, hidden: true },
    { id: 'tn1', kind: 'box', x: 820, y: 375, w: 420, h: 110, label: '数', sub: '[0.12, -0.83, 0.44 …]', size: 30, hidden: true },
    { id: 'td', kind: 'box', x: 100, y: 515, w: 300, h: 110, label: '資料', size: 30, hidden: true },
    { id: 'tm2', kind: 'ai', x: 480, y: 515, w: 260, h: 110, layout: 'row', label: 'モデル', size: 30, hidden: true },
    { id: 'tn2', kind: 'box', x: 820, y: 515, w: 420, h: 110, label: '数', sub: '[0.40, 0.07, -0.21 …]', size: 30, hidden: true },
    { id: 'tc', kind: 'box', x: 1360, y: 445, w: 480, h: 130, label: '数どうしを比べる', sub: '近さ 0.82', size: 30, hidden: true },

    // 3: リランカー（1 本の流れ。質問と候補を 1 つにつなげて読む）
    { id: 'rin', kind: 'box', x: 100, y: 375, w: 600, h: 150, label: 'しきい値はどこで変える？\n｜アカウントの編集画面の節', sub: '質問と候補を 1 つにつなげる', size: 28, hidden: true },
    { id: 'rm', kind: 'ai', x: 800, y: 375, w: 360, h: 150, label: 'リランカー', sub: '1 つのモデル', size: 30, hidden: true },
    { id: 'rs', kind: 'box', x: 1260, y: 375, w: 340, h: 150, label: '点 0.96', sub: '点は 1 つだけ出る', size: 32, hidden: true },
    {
      id: 'rmatch', kind: 'doc', x: 100, y: 610, w: 1740, h: 200, label: 'モデルの中で、質問の語と候補の語を突き合わせる', icon: 'eye', lineSize: 30, hidden: true,
      lines: [{ id: 'rm1', text: 'しきい値 ⇔ 閾値 % (1〜100)' }, { id: 'rm2', text: 'どこで ⇔ アカウントの編集画面' }],
    },

    // 4: 遅さの理由（質問のたびに候補の数だけ計算）
    {
      id: 'slow', kind: 'doc', x: 100, y: 370, w: 1000, h: 400, label: '質問が来るたびに、候補ごとに計算', icon: 'clock', lineSize: 28, hidden: true,
      lines: [
        { id: 'sw1', text: '質問｜候補 1 → モデル → 点' },
        { id: 'sw2', text: '質問｜候補 2 → モデル → 点' },
        { id: 'sw3', text: '質問｜候補 3 → モデル → 点' },
        { id: 'sw4', text: '…' },
        { id: 'sw50', text: '質問｜候補 50 → モデル → 点' },
      ],
    },
    { id: 'scnt', kind: 'box', x: 1200, y: 450, w: 640, h: 240, label: '50 件なら 50 回', sub: '前もって作っておけない', size: 40, hidden: true },

    // 3: 1 段目（RRF）
    {
      id: 'ra', kind: 'doc', x: 100, y: 370, w: 460, h: 410, label: '近さの順位', icon: 'search', lineSize: 24, hidden: true,
      lines: [
        { id: 'ra1', text: '1 アラートの設計の話' },
        { id: 'ra2', text: '2 しきい値が多い節' },
        { id: 'ra3', text: '3 通知の一覧' },
        { id: 'ra4', text: '…' },
        { id: 'ra9', text: '9 アカウントの編集画面の節' },
      ],
    },
    {
      id: 'rb', kind: 'doc', x: 620, y: 370, w: 460, h: 410, label: 'キーワードの順位', icon: 'search', lineSize: 24, hidden: true,
      lines: [
        { id: 'rb1', text: '1 しきい値が多い節' },
        { id: 'rb2', text: '2 アラートの設計の話' },
        { id: 'rb3', text: '3 通知の一覧' },
        { id: 'rb4', text: '…' },
        { id: 'rb6', text: '6 アカウントの編集画面の節' },
      ],
    },
    { id: 'rsum', kind: 'box', x: 1140, y: 460, w: 400, h: 200, label: '2 つの順位を\n足して 1 列に', sub: '広めに 50 件', size: 30, hidden: true },

    // 4〜5: 2 段目（リランカー）
    { id: 'rr', kind: 'ai', x: 640, y: 450, w: 300, h: 250, label: 'リランカー', sub: '質問と候補を\n並べて読む', size: 30, hidden: true },
    {
      id: 'top', kind: 'doc', x: 1040, y: 370, w: 460, h: 410, label: '並べ直した順', icon: 'para', lineSize: 24, hidden: true,
      lines: [
        { id: 't1', text: '1 アカウントの編集画面の節' },
        { id: 't2', text: '2 アラートの設計の話' },
        { id: 't3', text: '3 しきい値が多い節' },
        { id: 't4', text: '4 Slack の通知先の節' },
        { id: 't5', text: '5 通知の一覧' },
      ],
    },

    {
      id: 'dev', kind: 'doc', x: 100, y: 604, w: 1740, h: 184, label: 'portal では', icon: 'folder', lineSize: 26, hidden: true,
      lines: [
        { id: 'dv1', text: 'リランク：未着手（Cohere を予定）' },
        { id: 'dv2', text: 'いま：近さとキーワードの順位を足した順（RRF）で返している' },
      ],
    },
  ],
  edges: [
    { id: 'e0', from: 'cand', to: 'ai', fromSide: 'r', toSide: 'l', fromShift: -120 },
    { id: 'et1', from: 'tq', to: 'tm1', hidden: true },
    { id: 'et2', from: 'tm1', to: 'tn1', hidden: true },
    { id: 'et3', from: 'td', to: 'tm2', hidden: true },
    { id: 'et4', from: 'tm2', to: 'tn2', hidden: true },
    { id: 'et5', from: 'tn1', to: 'tc', hidden: true },
    { id: 'et6', from: 'tn2', to: 'tc', hidden: true },
    { id: 'er1', from: 'rin', to: 'rm', hidden: true },
    { id: 'er2', from: 'rm', to: 'rs', hidden: true },
    { id: 'erb', from: 'rb', to: 'rsum', hidden: true },
    { id: 'ec', from: 'cand', to: 'rr', fromSide: 'r', toSide: 'l', hidden: true },
    { id: 'et', from: 'rr', to: 'top', hidden: true },
    { id: 'e5', from: 'top', to: 'ai', fromSide: 'r', toSide: 'l', fromShift: -120, hidden: true },
    { id: 'ea', from: 'ai', to: 'ans', fromSide: 'b', toSide: 't', hidden: true },
  ],
  steps: [
    {
      caption: '質問を変えます。近い順の上位 3 件に、\n答えの節が入っていません。7 位にあります',
      dur: 7,
      set: { q: 'done', cand: 'next', c1: 'done', c2: 'done', c3: 'done', c4: 'idle', c5: 'idle', c6: 'idle', c7: 'problem', e0: 'done', ai: 'next' },
      badges: [
        { on: 'c7', text: '答えはここ', tone: 'lime', pos: 'right' },
        { on: 'e0', text: '上位 3 件だけ渡す', tone: 'light', pos: 'above' },
        { on: 'ai', text: '答えの節が届かない', tone: 'light', pos: 'bottom' },
      ],
      status: { text: '答えが 7 位', tone: 'light' },
    },
    {
      caption: 'ベクトルは、質問と資料を別々にモデルに通して数にし、\n最後に数どうしを比べます。資料の数は前もって作れるので速いです',
      dur: 10,
      set: {
        cand: 'hide', ai: 'hide', e0: 'hide',
        tq: 'active', et1: 'active', tm1: 'active', et2: 'active', tn1: 'active',
        td: 'active', et3: 'active', tm2: 'active', et4: 'active', tn2: 'active',
        et5: 'active', et6: 'active', tc: 'active',
      },
      delay: { tq: 0, et1: 0.3, tm1: 0.5, et2: 0.8, tn1: 1, td: 1.6, et3: 1.9, tm2: 2.1, et4: 2.4, tn2: 2.6, et5: 3.4, et6: 3.4, tc: 3.8 },
      badges: [
        { on: 'tm2', text: '別々に通す', tone: 'light', pos: 'bottom' },
        { on: 'tn2', text: '前もって作っておける', tone: 'lime', pos: 'bottom' },
        { on: 'tc', text: '比べるだけ。細かい意味はこぼれる', tone: 'light', pos: 'bottom' },
      ],
      status: { text: 'ベクトル：速い・粗い', tone: 'light' },
    },
    {
      caption: 'リランカーは、質問と候補を 1 つにつなげてモデルに読ませます。\n語と語を突き合わせるので、答えになっているかまで見分けられます',
      dur: 11,
      set: {
        tq: 'hide', et1: 'hide', tm1: 'hide', et2: 'hide', tn1: 'hide', td: 'hide', et3: 'hide', tm2: 'hide', et4: 'hide', tn2: 'hide',
        et5: 'hide', et6: 'hide', tc: 'hide',
        rin: 'active', er1: 'active', rm: 'active', er2: 'active', rs: 'active', rmatch: 'next', rm1: 'active', rm2: 'active',
      },
      delay: { rin: 0, er1: 0.5, rm: 0.8, er2: 1.6, rs: 1.9, rmatch: 2.6, rm1: 3.2, rm2: 3.8 },
      badges: [{ on: 'rin', text: '1 つの入力', tone: 'lime', pos: 'bottom' }],
      status: { text: 'リランカー：1 本の流れ', tone: 'lime' },
    },
    {
      caption: 'ただし、質問が来るたびに候補の数だけ計算します。\n50 件なら 50 回です。だから候補を絞ってから使います',
      dur: 9,
      set: {
        rin: 'hide', er1: 'hide', rm: 'hide', er2: 'hide', rs: 'hide', rmatch: 'hide',
        slow: 'next', sw1: 'active', sw2: 'active', sw3: 'active', sw4: 'next', sw50: 'active', scnt: 'active',
      },
      delay: { slow: 0, sw1: 0.4, sw2: 0.8, sw3: 1.2, sw4: 1.6, sw50: 2, scnt: 3 },
      badges: [{ on: 'scnt', text: '資料の数は前もって作れない', tone: 'light', pos: 'bottom' }],
      status: { text: '遅い：候補の数だけ計算', tone: 'light' },
    },
    {
      caption: 'そこで 2 段に分けます。1 段目は、近さの順位と\nキーワードの順位を足し合わせて、広めに 50 件取ります',
      dur: 9,
      set: {
        slow: 'hide', scnt: 'hide', cand: 'hide',
        ra: 'next', rb: 'next', ra9: 'active', rb6: 'active', erb: 'active', rsum: 'active',
      },
      delay: { ra: 0, rb: 0.3, ra9: 1, rb6: 1, erb: 1.8, rsum: 1.8 },
      badges: [{ on: 'rsum', text: '例：両方で上位なので残る', tone: 'lime', pos: 'bottom' }],
      status: { text: '1 段目（RRF）', tone: 'lime' },
    },
    {
      caption: '次に、リランカーという別のモデルが、質問と候補を\n1 件ずつ並べて読み、答えになっているかで点を付けます',
      dur: 10,
      set: {
        ra: 'hide', rb: 'hide', erb: 'hide', rsum: 'hide',
        cand: 'show+next', c1: 'next', c2: 'next', c3: 'next', c4: 'next', c5: 'next', c6: 'next', c7: 'next',
        ec: 'active', rr: 'active',
      },
      delay: { cand: 0, ec: 0.6, rr: 0.6 },
      badges: [
        { on: 'c1', text: '0.31', tone: 'light', pos: 'right', until: 7 },
        { on: 'c2', text: '0.28', tone: 'light', pos: 'right', until: 7 },
        { on: 'c3', text: '0.12', tone: 'light', pos: 'right', until: 7 },
        { on: 'c4', text: '0.22', tone: 'light', pos: 'right', until: 7 },
        { on: 'c5', text: '0.09', tone: 'light', pos: 'right', until: 7 },
        { on: 'c6', text: '0.07', tone: 'light', pos: 'right', until: 7 },
        { on: 'c7', text: '0.96', tone: 'lime', pos: 'right', until: 7 },
      ],
      status: { text: '2 段目（点を付ける）', tone: 'lime' },
    },
    {
      caption: '点の順に並べ直すと、\n7 位だった答えの節が 1 位に上がりました',
      dur: 6.5,
      set: { ec: 'done', rr: 'done', cand: 'dim', ai: 'hide', et: 'active', top: 'active', t1: 'active' },
      delay: { et: 0, top: 0.4, t1: 1 },
      badges: [{ on: 't1', text: '7 位 → 1 位', tone: 'lime', pos: 'right' }],
      status: { text: '7 位 → 1 位', tone: 'lime' },
    },
    {
      caption: '上位だけを AI に渡すので、答えも正しくなります',
      dur: 6.5,
      set: { et: 'done', top: 'done', t1: 'done', e5: 'active', ai: 'show+active', ea: 'active', ans: 'active' },
      delay: { e5: 0, ai: 0.4, ea: 1, ans: 1.4 },
      status: { text: '答えが正しい', tone: 'lime' },
    },
    {
      caption: 'portal ではリランクはまだ入っていません。\nいまは、近さとキーワードの順位を足した順で返しています',
      dur: 8.5,
      set: { q: 'hide', cand: 'hide', rr: 'hide', top: 'hide', ai: 'hide', ans: 'hide', ec: 'hide', et: 'hide', e5: 'hide', ea: 'hide', e0: 'hide', dev: 'active', dv1: 'next', dv2: 'active' },
      status: { text: 'portal では', tone: 'dark' },
      band: { text: 'portal：リランクは未着手（Cohere を予定）。いまは順位を足した順', mark: 'リランクは未着手' },
    },
  ],
});
