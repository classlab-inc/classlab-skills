// 図の型 flow（処理の流れ。flow と steps をまとめる）の見本。portal が push から本番に出るまでの 5 つの工程と、自動で進む範囲。
// 型の箱を 1 つ直す（edit）を使う。STEP の札の並び（tags・dir: 'down'）の書き方は engine/figures/flow.js の先頭
SCENES.push({
  no: 15,
  title: 'push から本番まで、真ん中は自動',
  mark: '自動',
  subtitle: '型：処理の流れ（flow）',
  figures: [{
    id: 'f', type: 'flow',
    steps: [
      { label: 'push', icon: 'branch' }, { label: 'テスト', icon: 'check' }, { label: 'ビルド', icon: 'blocks' },
      { label: 'デプロイ', icon: 'cloud' }, { label: '本番確認', icon: 'eye' },
    ],
    highlight: { from: 2, to: 4, label: 'CI と Vercel が自動で進める' },
    caption: '人がするのは、push と本番の確認だけ。',
    edit: { 'f.4': { sub: 'Vercel' } },                            // 型の箱を 1 つだけ直す
  }],
  steps: [
    {
      caption: 'portal は、push から本番まで 5 つの工程で出ます。',
      motion: [{ do: 'reveal', on: 'f', at: 0.3, only: ['f.1', 'f.2', 'f.3', 'f.4', 'f.5'] }],
    },
    {
      caption: 'テストからデプロイまでは、自動で進みます。',
      motion: [{ do: 'reveal', on: 'f', at: 0.2, only: ['f.hl', 'f.hl.label'] }],
    },
    {
      caption: 'push すると、工程を順に通って本番に届きます。',
      motion: [{ do: 'trace', on: 'f', at: 0.2 }],
    },
    {
      caption: '人がするのは、push と本番の確認だけです。',
      motion: [{ do: 'reveal', on: 'f', at: 0.2, only: ['f.caption'] }],
    },
    {
      caption: 'テストが落ちれば、その先の工程には進みません。',
      set: { 'f.2': 'problem', 'f.2-3': 'idle', 'f.3-4': 'idle', 'f.4-5': 'idle', 'f.3': 'idle', 'f.4': 'idle', 'f.5': 'idle' },
    },
  ],
});
