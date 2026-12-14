// 図の型 delta（いま → 変えた後。compare〈Before / After〉もこれで書く）の見本。LLM の利用量のアラートの設定を、どう変えるか。
// 変える行は太い輪郭と「変える」の札、警告（warn）の行は赤、変えない行は灰。型の箱を edit で 1 つ直す（変えない行の字）。
// 型のデータの書き方は engine/figures/delta.js の先頭
const BEFORE = ['d.head.before', 'd.head.after', 'd.1', 'd.1.label', 'd.1.before', 'd.2', 'd.2.label', 'd.2.before', 'd.3', 'd.3.label', 'd.3.before'];
SCENES.push({
  no: 11,
  title: 'アラートの設定をどう変えるか',
  mark: 'どう変えるか',
  subtitle: '型：いま → 変えた後（delta）',
  figures: [{
    id: 'd', type: 'delta',
    rows: [
      { label: 'しきい値', before: '90％で送る', after: '80％で送る', change: true },
      { label: '見る間隔', before: '5 分ごと', after: '変えない', change: false },
      { label: 'トークン', before: '30 日ごとに手で更新', after: '期限切れで止まった', change: 'warn' },
    ],
    edit: { 'd.2.after': { label: '変えない（5 分）' } },
  }],
  steps: [
    {
      caption: 'アラートの設定の、いまの形です。',
      motion: [{ do: 'reveal', on: 'd', at: 0.3, only: BEFORE }],
    },
    {
      caption: '変える所だけ、右の箱が光ります。',
      motion: [{ do: 'reveal', on: 'd', at: 0.2 }],
    },
    {
      caption: 'しきい値は 80％に下げて、早めに知らせます。',
      motion: [{ do: 'trace', on: 'd', at: 0.3, to: 'd.1' }],
    },
    {
      caption: 'トークンは手で更新していて、期限が切れて止まりました。',
      motion: [{ do: 'trace', on: 'd', at: 0.3, to: 'd.3' }],
    },
    {
      caption: '見る間隔は変えません。変える範囲が、これで分かります。',
      motion: [{ do: 'ripple', on: 'd.2.after', at: 0.3 }],
    },
  ],
});
