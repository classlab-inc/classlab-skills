// 図の型 chart（棒グラフ）の見本。LLM の利用量が上限で止まった回数が、アラートを入れて減った（数字は例）。
// 型で並べて（figures）、決まった動き（reveal）を only で 3 回に分けて出す。型の字を 1 つだけ直す（edit）を使う。
// 型のデータの書き方は engine/figures/chart.js の先頭
SCENES.push({
  no: 22,
  title: '上限で止まる回数が減った',
  mark: '減った',
  subtitle: '型：棒グラフ（chart）・数字は例',
  figures: [{
    id: 'c', type: 'chart', title: 'LLM が上限で止まった回数', unit: '回',
    bars: [{ label: '9 月', value: 12 }, { label: '10 月', value: 7 }, { label: '11 月', value: 2, highlight: true }],
    kpi: { title: '止まった回数', value: 83, unit: '％減', note: '9 月と 11 月の比較' },
    edit: { 'c.3.label': { label: '11 月（導入後）' } }, // ① 型の字を 1 つだけ直す
  }],
  steps: [
    {
      caption: '9 月は 12 回、10 月は 7 回、上限で止まりました。',
      motion: [{ do: 'reveal', on: 'c', at: 0.3, only: ['c.card', 'c.title', 'c.base', 'c.base.l', 'c.base.r', 'c.1', 'c.1.value', 'c.1.label', 'c.2', 'c.2.value', 'c.2.label'] }],
    },
    {
      caption: '10 月の途中で、利用量のアラートを入れました。',
      badges: [{ on: 'c.2', text: 'ここでアラートを入れた', tone: 'lime', pos: 'right', dx: 16 }],
      motion: [{ do: 'ripple', on: 'c.2', at: 0.4 }],
    },
    {
      caption: '11 月は、止まる回数が 2 回に減りました。',
      motion: [{ do: 'reveal', on: 'c', at: 0.2, only: ['c.3', 'c.3.value', 'c.3.label'] }],
    },
    {
      caption: '9 月と比べると、止まる回数が 83％ 減っています。',
      motion: [{ do: 'reveal', on: 'c', at: 0.2, only: ['c.kpi', 'c.kpi.title', 'c.kpi.value', 'c.kpi.unit', 'c.kpi.note'] }],
    },
    {
      caption: '早めに知らせると、止まる前に手を打てます。',
      set: { 'c.3': 'active', 'c.1': 'dim', 'c.2': 'dim' },
      motion: [{ do: 'ripple', on: 'c.kpi.value', at: 0.4 }],
    },
  ],
});
