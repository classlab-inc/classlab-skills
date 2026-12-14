// 図の型 timeline（年表とロードマップ）の見本。RAG の 4 つの段階を、左下から右上へ上がる丸の段階で出す（元の tech の roadmap）。
// 型で並べて（figures）、決まった動き（reveal）で丸と札 → 矢印が伸びて次の丸 → 現在地の札の順に出す。
// 型の字を直す（edit）を 1 回使う。variant を省くと年表（横の軸に点・日付・出来事の箱）。型のデータの書き方は engine/figures/timeline.js の先頭
SCENES.push({
  no: 21,
  title: 'RAG の 4 つの段階',
  mark: '4 つの段階',
  subtitle: '型：年表とロードマップ（timeline）',
  figures: [{
    id: 'y', type: 'timeline', variant: 'roadmap', current: 2,
    events: [
      { date: '2020', title: 'RAG', note: '近さで探して渡す' },
      { date: '2023', title: 'rerank', note: '並べ直す' },
      { date: '2024', title: 'Graph\nRAG', note: 'つながりをたどる' },
      { date: '2025', title: 'Agent\nRAG', note: '考えて探し直す' },
    ],
    edit: { 'y.4.note': { label: '探し直す' } },   // ① 型の字を 1 つだけ直す（札の字を短く）
  }],
  steps: [
    { caption: 'RAG は、近い資料を探して渡すことから始まりました。', motion: [{ do: 'reveal', on: 'y', at: 0.3, events: [1] }] },
    { caption: 'rerank で、探した資料を並べ直します。', motion: [{ do: 'reveal', on: 'y', at: 0.2, events: [2] }] },
    { caption: 'つながりをたどる GraphRAG、考えて探し直す\nAgent RAG が続きます。', motion: [{ do: 'reveal', on: 'y', at: 0.2, events: [3, 4] }] },
    { caption: 'portal の検索は、いま rerank の段にいます。', motion: [{ do: 'reveal', on: 'y', at: 0.3, part: 'current' }] },
    {
      caption: '次は、つながりをたどる GraphRAG です。',
      set: { 'y.2': 'plain', 'y.3': 'active' },
      motion: [{ do: 'ripple', on: 'y.3', at: 0.4 }],
    },
  ],
});
