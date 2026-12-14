// 図の型 hub（ハブ）の見本。Claude Code・Cursor・Slack の bot が、portal の MCP サーバー 1 つを通って API や Asana につながる。
// 型の箱を 1 つ直す（edit）を使う。型のデータの書き方は engine/figures/hub.js の先頭
const INS = ['h.in.1', 'h.in.2', 'h.in.3'];
const OUTS = ['h.out.1', 'h.out.2', 'h.out.3', 'h.out.4'];
const KEEP = ['h.in.1', 'h.out.4', 'h.in.1-center', 'h.center-out.4'];
const LINES = INS.map(k => `${k}-center`).concat(OUTS.map(k => `h.center-${k.slice(2)}`));
SCENES.push({
  no: 14,
  title: 'バラバラの入口を、1 つに',
  mark: '1 つに',
  subtitle: '型：ハブ（hub）',
  figures: [{
    id: 'h', type: 'hub',
    inputsLabel: '使う道具',
    inputs: [{ label: 'Claude Code', icon: 'terminal' }, { label: 'Cursor', icon: 'pencil' }, { label: 'Slack の bot', icon: 'chat' }],
    center: { title: 'MCP サーバー', sub: 'portal の入口' },
    outputsLabel: 'つながる先',
    outputs: [{ label: 'portal API', icon: 'api' }, { label: 'Asana', icon: 'plan' }, { label: 'GitHub', icon: 'branch' }, { label: '利用量', icon: 'database' }],
    edit: { 'h.out.4': { sub: '5 分ごとに集計' } },                 // 型の箱を 1 つだけ直す
  }],
  steps: [
    {
      caption: 'Claude Code も Cursor も、portal を読みに来ます。',
      motion: [{ do: 'reveal', on: 'h', at: 0.3, only: INS.concat(['h.head.in']) }],
    },
    {
      caption: '入口を、1 つの MCP サーバーにまとめます。',
      motion: [{ do: 'reveal', on: 'h', at: 0.2, only: ['h.center'] }],
    },
    {
      caption: 'MCP サーバーが、API や Asana につなぎます。',
      motion: [{ do: 'reveal', on: 'h', at: 0.2, only: OUTS.concat(['h.head.out']) }],
    },
    {
      caption: '頼みは真ん中を通って、つながる先へ届きます。',
      motion: [{ do: 'trace', on: 'h', at: 0.2 }],
    },
    {
      caption: 'LLM の利用量も、同じ入口から読めます。',
      // 前のたどりの光った線と箱を戻す（今からたどる道の線と箱は、自分の set が trace に勝つので書かない）
      set: Object.fromEntries(LINES.concat(INS, OUTS).filter(id => !KEEP.includes(id)).map(id => [id, 'plain'])),
      motion: [{ do: 'trace', on: 'h', at: 0.3, from: 'h.in.1', to: 'h.out.4' }],
    },
  ],
});
