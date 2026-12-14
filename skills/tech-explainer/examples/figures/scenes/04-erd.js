// 図の型 erd（ER 図）の見本。portal の検索のデータ（取込み元・かたまり・つながり・ベクトル）の 4 つの表と、数の関係（1 対 N・1 対 1）。
// 型で並べて（figures）、決まった動き（reveal の part で表と線を分けて出す・trace でたどる）を使う。数は線の端の記号（1＝短い縦線・
// 多＝カラスの足）、表の札「追加」（change: 'new'）と関係の名前（label。線の横の字）も見せる。
// 型の外に自分の箱（質問のベクトル）を足して、型の表とつなぐ。型のデータの書き方は engine/figures/erd.js の先頭
const PATH = ['e.取込み元', 'e.かたまり', 'e.つながり', 'e.取込み元-かたまり', 'e.かたまり-つながり'];
SCENES.push({
  no: 4,
  title: '検索のデータの形',
  mark: 'データの形',
  subtitle: '型：ER 図（erd）',
  figures: [{
    id: 'e', type: 'erd',                                              // 置き場所は既定（ステージいっぱい）
    entities: [
      { name: '取込み元', columns: [{ name: 'id', key: 'PK' }, '種類', 'リポジトリ'] },
      { name: 'かたまり', columns: [{ name: 'id', key: 'PK' }, { name: '取込み元 id', key: 'FK' }, '本文'] },
      { name: 'つながり', columns: [{ name: 'id', key: 'PK' }, { name: 'から id', key: 'FK' }, { name: 'へ id', key: 'FK' }] },
      { name: 'ベクトル', columns: [{ name: 'かたまり id', key: 'PK' }, '中身（1024 次元）'], pos: 'r2c2', change: 'new' }, // かたまりの真下。今回足した表
    ],
    relations: [
      { from: '取込み元', to: 'かたまり', card: '1:N', label: '分ける' },  // 名前は線の上の字
      { from: 'かたまり', to: 'つながり', card: '1:N' },
      { from: 'かたまり', to: 'ベクトル', card: '1:1' },
    ],
  }],
  nodes: [
    // 型の外に自分で足す箱（空いている右下の場所。型のベクトルの表と高さの真ん中をそろえてつなぐ）
    { id: 'q', kind: 'box', layout: 'row', icon: 'search', state: 'plain', hidden: true, x: 1401, y: 698, w: 410, h: 110, label: '質問のベクトル', sub: '近いものを探す' },
  ],
  // 札は型の線と同じ線の横の字（labelPos。横の線は上）。線に乗る丸札（既定の on）にすると、型の関係の名前と見た目がそろわない
  edges: [{ id: 'toVec', from: 'q', to: 'e.ベクトル', label: '比べる', labelPos: 'above', hidden: true }],
  steps: [
    {
      caption: '検索のデータは、4 つの表に分けて持っています。',
      motion: [{ do: 'reveal', on: 'e', at: 0.3, part: 'tables' }],
    },
    {
      caption: '線の端の形で、数の関係を示します。',
      motion: [{ do: 'reveal', on: 'e', at: 0.2, part: 'relations' }],
    },
    {
      caption: '取込み元から、かたまりを通ってつながりへたどれます。',
      motion: [{ do: 'trace', on: 'e', at: 0.2, to: 'e.つながり' }],
    },
    {
      caption: 'かたまり 1 つに、ベクトルは 1 つだけです。',
      set: { ...Object.fromEntries(PATH.map(id => [id, 'plain'])), 'e.かたまり': 'active', 'e.かたまり-ベクトル': 'active', 'e.ベクトル': 'active' },
      motion: [{ do: 'ripple', on: 'e.かたまり', at: 0.6 }, { do: 'ripple', on: 'e.ベクトル', at: 0.9 }],
    },
    {
      caption: '探すときは、質問のベクトルと近いものを選びます。',
      set: { 'e.かたまり': 'plain', 'e.かたまり-ベクトル': 'plain' },
      motion: [{ do: 'pop', on: 'q', at: 0.3 }, { do: 'grow', on: 'toVec', at: 0.6, dur: 0.6 }, { do: 'ripple', on: 'e.ベクトル', at: 1.2 }],
    },
  ],
});
