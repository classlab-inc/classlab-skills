// 図の型 dfd（データフロー図）の見本。RAG の取込みと検索のデータの流れ（level 1: 外は上、処理は真ん中、保管所は下）。
// 型で並べて（figures）、決まった動き（reveal・trace）で出してたどる。型の外の自分の箱を型の箱とつなぐ例を 1 つ入れる。
// 型のデータの書き方は engine/figures/dfd.js の先頭（level 0 の文脈図も同じ型で書ける）
// 保管所の形は資料に合わせて選ぶ: 既定は DFD の左右が開いた長方形（仕切りの左に id）。データベースらしく見せるなら図に storeShape: 'cylinder'
// （円柱。id は「D1 索引」と名前の前に）、保管所ごとに変えるなら stores の箱に shape: 'cylinder' | 'open'
SCENES.push({
  no: 17,
  title: 'RAG のデータの流れ',
  mark: 'データの流れ',
  subtitle: '型：データフロー図（dfd）',
  figures: [{
    id: 'd', type: 'dfd', level: 1, area: [100, 262, 1400, 610],          // 型の置き場所（右に自分の箱の場所を空ける）
    processes: [{ id: '1', label: '切る' }, { id: '2', label: '埋込む' }, { id: '3', label: '探す' }],
    externals: ['資料', 'エンジニア'],
    stores: [{ id: 'D1', label: '索引' }],
    flows: [
      { from: '資料', to: '1', label: '本文' },
      { from: '1', to: '2', label: '断片' },
      { from: '2', to: 'D1', label: 'ベクトル' },
      { from: 'エンジニア', to: '3', label: '問い' },
      { from: 'D1', to: '3', label: '近い断片' },
      { from: '3', to: 'エンジニア', label: '答え' },
    ],
  }],
  nodes: [
    // 型の外に自分で足す箱（型の「探す」の丸とつなぐ）
    { id: 'llm', kind: 'ai', state: 'plain', x: 1590, y: 488, w: 230, h: 150, label: 'LLM', hidden: true },
  ],
  edges: [{ id: 'toLlm', from: 'd.p.3', to: 'llm', fromSide: 'r', toSide: 'l', arrow: 'both', hidden: true }],
  steps: [
    {
      caption: 'RAG のデータの流れを、データフロー図で見ます。',
      motion: [{ do: 'reveal', on: 'd', at: 0.3 }],
    },
    {
      caption: '資料は切って埋め込み、索引にためておきます。',
      motion: [{ do: 'trace', on: 'd', at: 0.2, from: 'd.x.1', to: 'd.s.D1' }],
    },
    {
      caption: '問いが来たら、索引から近い断片を探して答えます。',
      set: { 'd.x.1-p.1': 'plain', 'd.p.1-p.2': 'plain', 'd.p.2-s.D1': 'plain', 'd.x.1': 'plain', 'd.p.1': 'plain', 'd.p.2': 'plain' },
      motion: [{ do: 'trace', on: 'd', at: 0.2, from: 'd.s.D1', to: 'd.x.2' }],
    },
    {
      caption: '答えの文は、探した断片をもとに LLM が書きます。',
      set: { 'd.p.3': 'active' },
      motion: [{ do: 'pop', on: 'llm', at: 0.3 }, { do: 'grow', on: 'toLlm', at: 0.5, dur: 0.5 }, { do: 'ripple', on: 'llm', at: 1.0 }],
    },
    {
      caption: '処理は丸、外の人は四角、保管所は左右の開いた長方形で表します。',
      set: { 'llm': 'done', 'toLlm': 'done' },
    },
  ],
});
