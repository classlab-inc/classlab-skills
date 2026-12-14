// 図の型 pyramid（ピラミッド）の見本。portal のテストを 3 つの層に分けて積む。
// 型で並べて（figures）、決まった動き（reveal・trace）で出してたどる。型の箱の字を 1 つ直す（edit）。
// 型のデータの書き方は engine/figures/pyramid.js の先頭
SCENES.push({
  no: 25,
  title: 'portal のテストの積み方',
  mark: 'テストの積み方',
  subtitle: '型：ピラミッド（pyramid）',
  figures: [{
    id: 'p', type: 'pyramid',
    levels: [
      { label: 'E2E', desc: '少なく・本番に近い形で' },
      { label: '結合', desc: 'DB や API とつなぐ' },
      { label: '単体', desc: '多く・速く回す' },
    ],
    edit: { 'p.3.desc': { label: '多く・速く回す（vitest）' } },   // ① 型の字を 1 つだけ直す
  }],
  steps: [
    { caption: 'portal のテストは、3 つの層に分けて積みます。', motion: [{ do: 'reveal', on: 'p', at: 0.3 }] },
    { caption: '土台は単体テストです。数を多く、速く回します。', motion: [{ do: 'trace', on: 'p', at: 0.2, to: 'p.3' }] },
    { caption: '結合テストは、DB や API とつないで確かめます。', motion: [{ do: 'trace', on: 'p', at: 0.2, to: 'p.2' }] },
    { caption: 'E2E は本番に近い形で、少しだけ流します。', motion: [{ do: 'trace', on: 'p', at: 0.2, to: 'p.1' }] },
    { caption: '上の層ほど遅いので、数を少なくします。', set: { 'p.1': 'active', 'p.2': 'plain', 'p.3': 'plain' }, motion: [{ do: 'ripple', on: 'p.1', at: 0.3 }] },
  ],
});
