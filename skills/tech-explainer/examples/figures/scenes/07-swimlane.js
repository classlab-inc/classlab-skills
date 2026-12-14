// 図の型 swimlane（スイムレーン／BPMN）の見本。Agent RAG で、エンジニア・AI・Claude Code のだれが何をするか。
// 型で並べて（figures）、決まった動き（reveal・trace）で出してたどる。「足りた？」で「いいえ」なら考え直して探し直す（trace の choose）。
// 表し方は元の tech（slidegen の swimlane）に合わせてある: 枠と区切りは細い灰、線の札は線の横の字、いちばん下は薄い灰のデータ（仕組み）の帯（dataLane）、
// 変わる所に「変わる」の札（changed）。同じプールの中の順番の流れはレーンをまたいでも実線。「答える」から保管所「記録」への線は点線
// （BPMN 2.0 のデータの関連付け。型が自動で点線にする）。型のデータの書き方は engine/figures/swimlane.js の先頭
// 保管所の形は資料に合わせて選ぶ: 元の tech の絵に合わせて storeShape: 'open'（左右が開いた横長の長方形）にしてある。
// BPMN の決まりどおりの円柱にするなら storeShape を消す（既定 'cylinder'）。箱ごとに変えるときは nodes の箱に shape: 'cylinder' | 'open'
// As-Is・To-Be は step の status で出す（As-Is は { text: 'As-Is', tone: 'dark' }、To-Be は { text: 'To-Be', tone: 'lime' }）。
// To-Be の図で「変わる」の札（changed）と組み合わせると、どこが変わるかが読める（下の 5 番目のステップ）
// 3 レーン＋データの帯は高さ 600 の area に入らない（ゲートウェイと戻りの線のある帯が高い）ので、仕組みの Claude Code をデータの帯にする
const CROSS = ['b.q-think', 'b.think-search', 'b.search-ok', 'b.answer-read']; // レーンをまたぐ順番の流れ（実線）
SCENES.push({
  no: 7,
  title: 'Agent RAG で、だれが何をするか',
  mark: 'だれが何をするか',
  subtitle: '型：スイムレーン（swimlane）',
  figures: [{
    id: 'b', type: 'swimlane', area: [100, 250, 1540, 630],          // 型の置き場所（ステージの高さいっぱい。戻りの線の札を線の上に置ける）
    lanes: ['エンジニア', 'AI'],
    dataLane: 'Claude Code',                                         // いちばん下の薄い灰の帯（データ・仕組みのレーン）
    storeShape: 'open',                                              // 保管所の形（元の tech の絵と同じ、左右が開いた長方形。既定は円柱）
    nodes: [
      { id: 'q', type: 'start', label: '質問する', lane: 'エンジニア', col: 1 },
      { id: 'think', label: '考える', sub: '何を探すか', lane: 'AI', col: 2 },
      { id: 'search', label: '探す', sub: '道具を使う', lane: 'Claude Code', col: 3 },
      { id: 'ok', type: 'decision', label: '足りた？', lane: 'AI', col: 4 },
      { id: 'answer', label: '答える', lane: 'AI', col: 5, changed: true }, // 右上に「変わる」の札（changeTag で字を変えられる）
      { id: 'read', type: 'end', label: '答えを読む', lane: 'エンジニア', col: 6 },
      { id: 'log', type: 'store', label: '記録', lane: 'Claude Code', col: 5 },   // データの保管所（storeShape で左右が開いた長方形）
    ],
    edges: [
      { from: 'q', to: 'think' }, { from: 'think', to: 'search' }, { from: 'search', to: 'ok' },
      { from: 'ok', to: 'think', label: 'いいえ', route: 'above' },   // 戻りの線は帯の上側を通す（「考える」の上の辺に、左からの線と 2 本で入る）
      { from: 'ok', to: 'answer', label: 'はい' }, { from: 'answer', to: 'read' },
      { from: 'answer', to: 'log' },                                   // 保管所への線は点線（データの関連付け。trace は通らない）
    ],
  }],
  steps: [
    {
      caption: 'Agent RAG で、だれが何をするかをレーンに分けます。',
      motion: [{ do: 'reveal', on: 'b', at: 0.3 }],
    },
    {
      caption: '足りないと見たら、考え直して探し直します。',
      motion: [{ do: 'trace', on: 'b', at: 0.2, choose: { 'b.ok': 'b.think' } }],
    },
    {
      caption: '足りたら答えを返し、エンジニアが読みます。',
      set: { 'b.ok-think': 'plain' },                                  // 前のたどりの光った戻りの線を戻す（通った線は光ったまま残るため）
      motion: [{ do: 'trace', on: 'b', at: 0.2, from: 'b.think', choose: { 'b.ok': 'b.answer' } }],
    },
    {
      caption: '答えは Claude Code の記録に残します。保管所への線は点線です。',
      // たどりの光った線と ✓ を戻して、記録への点線だけを光らせる
      set: { ...Object.fromEntries(CROSS.concat(['b.ok-answer', 'b.q', 'b.think', 'b.search', 'b.answer', 'b.read']).map(id => [id, 'plain'])), 'b.answer-log': 'active', 'b.log': 'active' },
      motion: [{ do: 'ripple', on: 'b.log', at: 0.6 }],
    },
    {
      caption: '変わるのは、確かめてから答えるところです。',
      status: { text: 'To-Be', tone: 'lime' },                          // As-Is・To-Be の札（見出しの右）。changed の札と組み合わせる
      set: { 'b.answer-log': 'plain', 'b.log': 'plain', 'b.answer': 'active' },
      motion: [{ do: 'ripple', on: 'b.answer', at: 0.4 }],
    },
  ],
});
