// 図の型 hierarchy（階層図）の見本。portal の src/lib の 4 つの層（domain・application・infrastructure・interfaces）と、その中の部品。
// 型で並べて（figures）、決まった動き（reveal の only で段ごとに出す・trace でたどる）を使う。
// 型の外に自分の箱（AGENTS.md）を足して、型の根とつなぐ。型のデータの書き方は engine/figures/hierarchy.js の先頭
const LAYERS = ['h.1', 'h.2', 'h.3', 'h.4'];
const PARTS = ['h.1.1', 'h.2.1', 'h.2.2', 'h.3.1', 'h.3.2', 'h.4.1'];
SCENES.push({
  no: 5,
  title: 'src/lib の 4 つの層',
  mark: '4 つの層',
  subtitle: '型：階層図（hierarchy）',
  figures: [{
    id: 'h', type: 'hierarchy',                                        // 置き場所は既定。direction も既定（down: 根が上）
    root: 'src/lib',
    children: [
      { label: 'domain', sub: 'ルールの芯', children: ['Entity'] },
      { label: 'application', sub: 'やること', children: ['UseCase', 'Port'] },
      { label: 'infrastructure', sub: '外とつなぐ', children: ['adapter', 'container'] },
      { label: 'interfaces', sub: '入口', children: ['middleware'] },
    ],
  }],
  nodes: [
    // 型の外に自分で足す箱（根の左の空いている場所。型の根 src/lib とつなぐ）
    { id: 'rule', kind: 'box', layout: 'row', icon: 'doc', state: 'plain', hidden: true, x: 101, y: 272, w: 440, h: 104, label: 'AGENTS.md', sub: '層のつなぎ方の決まり' },
  ],
  // 札は型の線と同じ線の横の字（labelPos。横の線は上）。線に乗る丸札（既定の on）にすると、ほかの型の線の札と見た目がそろわない
  edges: [{ id: 'toRoot', from: 'rule', to: 'h.root', label: '決める', labelPos: 'above', hidden: true }],
  steps: [
    {
      caption: 'portal のコードの芯は、4 つの層に分かれます。',
      motion: [{ do: 'reveal', on: 'h', at: 0.3, only: ['h.root'].concat(LAYERS) }],
    },
    {
      caption: '層の中に、それぞれの部品が入ります。',
      motion: [{ do: 'reveal', on: 'h', at: 0.2, only: PARTS }],
    },
    {
      caption: 'DB とつなぐ部品は、infrastructure の adapter です。',
      motion: [{ do: 'trace', on: 'h', at: 0.2, to: 'h.3.1' }],
    },
    {
      caption: '層のつなぎ方の決まりは、AGENTS.md に書いてあります。',
      set: { 'h.3': 'plain', 'h.3.1': 'plain', 'h.root-3': 'plain', 'h.3-3.1': 'plain', 'h.root': 'active' },
      motion: [{ do: 'pop', on: 'rule', at: 0.3 }, { do: 'grow', on: 'toRoot', at: 0.6, dur: 0.6 }, { do: 'ripple', on: 'h.root', at: 1.2 }],
    },
    {
      caption: '新しい部品は、役目に合う層に足します。',
      set: { 'h.root': 'plain', rule: 'done', toRoot: 'done', ...Object.fromEntries(LAYERS.map(id => [id, 'active'])) },
    },
  ],
});
