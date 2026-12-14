// 図の型 options（案の比較）の見本。LLM の利用量を取りに行く仕組みの直し方を 3 案で比べる。
// 案ごとの枠に小さな構成図と 1 行の評価。おすすめの案は丸い札と、reveal の終わりに太い強調の枠。型の評価の字を edit で 1 つ直す例も入れる。
// 型のデータの書き方は engine/figures/options.js の先頭
const FRAMES = ['o.1', 'o.1.title', 'o.2', 'o.2.title', 'o.3', 'o.3.title'];
SCENES.push({
  no: 12,
  title: '利用量の取り方を 3 案で比べる',
  mark: '3 案',
  subtitle: '型：案の比較（options）',
  figures: [{
    id: 'o', type: 'options',
    options: [
      { title: '案 1 いまの形', pick: 'おすすめ',
        nodes: [{ label: 'cron', tone: 'sol', edge: '呼ぶ' }, { label: 'Vercel', tone: 'hi' }],
        side: { of: 2, label: 'Vault', shape: 'store', edge: '読む' }, verdict: '費用ほぼ 0 円', good: true },
      { title: '案 2 毎回起動',
        nodes: [{ label: 'cron', tone: 'sol', edge: 'ジョブ指定' }, { label: 'Worker', tone: 'hi', note: '20 件で終了' }],
        verdict: '20 件ごとに起動' },
      { title: '案 3 常駐',
        nodes: [{ label: 'cron', tone: 'sol' }, { label: '指示箱', shape: 'store' }, { label: 'Worker（常駐）', tone: 'hi' }],
        verdict: '月 10,000 円' },
    ],
    edit: { 'o.3.verdict': { label: '1 本 月 10,000 円' } },   // 型の字を 1 つだけ直す（評価の字）
  }],
  steps: [
    {
      caption: '利用量を取りに行く仕組みを、3 つの案で比べます。',
      motion: [{ do: 'reveal', on: 'o', at: 0.3, only: FRAMES }],
    },
    {
      caption: '案ごとに、つなぎ方と費用が違います。',
      motion: [{ do: 'reveal', on: 'o', at: 0.2 }],
    },
    {
      caption: '案 1 は、いまの pg_cron が Vercel を呼ぶ形です。',
      motion: [{ do: 'trace', on: 'o', at: 0.3, card: 'o.1' }],
    },
    {
      caption: '案 3 は止まりませんが、月に 10,000 円かかります。',
      set: { 'o.1.1': 'plain', 'o.1.2': 'plain', 'o.1.side': 'plain', 'o.1.1-2': 'plain', 'o.1.2-side': 'plain' },
      motion: [{ do: 'trace', on: 'o', at: 0.3, card: 'o.3' }],
    },
    {
      caption: '費用がほぼかからない、案 1 をおすすめします。',
      set: { 'o.3.1': 'plain', 'o.3.2': 'plain', 'o.3.3': 'plain', 'o.3.1-2': 'plain', 'o.3.2-3': 'plain' },
      motion: [{ do: 'ripple', on: 'o.1', at: 0.3 }],
    },
  ],
});
