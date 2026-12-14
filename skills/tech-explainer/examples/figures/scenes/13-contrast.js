// 図の型 contrast（2 つの流れの対比）の見本。LLM の利用量のアラートで、トークンの書き戻しが 504 で失敗したとき、
// 退避が無い場合とある場合を左右に並べる。型の箱を 1 つ直す（edit）を使う。型のデータの書き方は engine/figures/contrast.js の先頭
SCENES.push({
  no: 13,
  title: '違いは、書く前の退避だけ',
  mark: '退避',
  subtitle: '型：2 つの流れの対比（contrast）',
  figures: [{
    id: 'c', type: 'contrast',
    left: { label: '退避なし', steps: ['書き戻しが 504', { label: '誰も気づかない', style: 'dashed' }, { label: 'アラートが止まる', style: 'warn' }] },
    right: { label: '退避あり', steps: ['書き戻しが 504', '退避から書き直す', { label: 'アラートが続く', style: 'sol' }], note: '504 → 5 分後に書き直し' },
    edit: { 'c.left.3': { label: '翌朝まで止まる' } },                // 型の箱を 1 つだけ直す（字）
  }],
  steps: [
    {
      caption: 'トークンの書き戻しが 504 で失敗したときを比べます。',
      motion: [{ do: 'reveal', on: 'c', at: 0.3, only: ['c.left', 'c.right', 'c.left.tag', 'c.right.tag', 'c.left.1', 'c.right.1'] }],
    },
    {
      caption: '同じ失敗から、2 つの流れに分かれます。',
      motion: [{ do: 'reveal', on: 'c', at: 0.2, only: ['c.left.2', 'c.left.3', 'c.right.2', 'c.right.3', 'c.left-right'] }],
    },
    {
      caption: '退避が無いと、アラートが止まったままになります。',
      motion: [{ do: 'trace', on: 'c', at: 0.2, side: 'left' }],
    },
    {
      caption: '退避があれば、次の回に書き直してアラートが続きます。',
      motion: [{ do: 'trace', on: 'c', at: 0.2, side: 'right' }],
    },
    {
      caption: '違いは、書く前に退避するかどうかだけです。',
      motion: [{ do: 'reveal', on: 'c', at: 0.2, only: ['c.right.note'] }],
    },
  ],
});
