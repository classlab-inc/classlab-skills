// 部品の見本（確かめ用）。図の型が使う新しい部品を 1 場面に並べる:
// 形 shape（circle 丸・diamond ひし形・cylinder 円柱）・太い輪郭 thick・最初の状態 state・ずっと点線 dotted・両向きの矢印 arrow: 'both'・
// 普通の見た目 plain（hidden の線を plain にして grow すると、普通の見た目のまま伸びる）・アイコン 8 個
const ICONS = [
  ['database', 'データベース'], ['server', 'サーバー'], ['cloud', 'クラウド'], ['queue', 'キュー'],
  ['browser', 'ブラウザ'], ['phone', 'スマホ'], ['gear', '歯車'], ['api', 'API'],
];
const icon = ([name, label], i) => ({ id: `i-${name}`, kind: 'icon', icon: name, label, size: 24, state: 'plain',
  x: 1190 + (i % 4) * 160, y: 350 + Math.floor(i / 4) * 260, w: 150, h: 160 });
const FLOW = ['s', 'api', 'gw', 'end', 'db', 'q'];
SCENES.push({
  no: 2,
  title: '形と線の部品',
  mark: '形と線',
  subtitle: '丸・ひし形・円柱・点線・両向きの矢印・太い輪郭・アイコン',
  nodes: [
    { id: 's', kind: 'box', shape: 'circle', x: 110, y: 304, w: 72, h: 72 },
    { id: 'st', kind: 'text', x: 86, y: 396, w: 120, h: 34, label: '開始', size: 24 },
    { id: 'api', kind: 'box', layout: 'row', icon: 'api', x: 250, y: 285, w: 280, h: 110, label: 'API', sub: '受け付ける' },
    { id: 'gw', kind: 'box', shape: 'diamond', x: 630, y: 280, w: 220, h: 120, label: 'OK？', size: 28 },
    { id: 'end', kind: 'box', shape: 'circle', thick: true, x: 1010, y: 304, w: 72, h: 72 },
    { id: 'et', kind: 'text', x: 986, y: 396, w: 120, h: 34, label: '終了', size: 24 },
    { id: 'db', kind: 'box', shape: 'cylinder', x: 610, y: 560, w: 260, h: 160, label: 'データベース', sub: '読む・書く' },
    { id: 'q', kind: 'box', layout: 'row', icon: 'queue', x: 230, y: 590, w: 320, h: 110, label: 'キュー', sub: 'あとで送る' },
    { id: 'icons', kind: 'frame', static: true, x: 1160, y: 300, w: 670, h: 540, label: 'アイコン（足した 8 個）' },
    ...ICONS.map(icon),
  ],
  edges: [
    { id: 'e1', from: 's', to: 'api', hidden: true },
    { id: 'e2', from: 'api', to: 'gw', hidden: true },
    { id: 'e3', from: 'gw', to: 'end', label: 'はい', hidden: true },
    { id: 'e4', from: 'gw', to: 'db', arrow: 'both', hidden: true },
    { id: 'm1', from: 'api', to: 'q', dotted: true, hidden: true },
  ],
  steps: [
    { caption: '形と線の部品を確かめる見本です。' },
    {
      caption: '丸・ひし形・円柱にも、厚みが付きます。',
      set: Object.fromEntries(FLOW.concat(['e1', 'e2', 'e3']).map(id => [id, 'plain'])),
      motion: [{ do: 'grow', on: 'e1', at: 0.3, dur: 0.5 }, { do: 'grow', on: 'e2', at: 0.8, dur: 0.5 }, { do: 'grow', on: 'e3', at: 1.3, dur: 0.5 }],
    },
    {
      caption: 'ひし形で分かれ、データベースと読み書きします。',
      set: { gw: 'active' },
      motion: [{ do: 'grow', on: 'e4', at: 0.3, dur: 0.7 }, { do: 'packet', on: 'e4', at: 1.1, dur: 1.0, text: '読む' }],
    },
    {
      caption: '別の仕組みへの連絡は、ずっと点線で描きます。',
      set: { gw: 'plain', e4: 'done', api: 'active' },
      motion: [{ do: 'grow', on: 'm1', at: 0.3, dur: 0.7 }, { do: 'packet', on: 'm1', at: 1.1, dur: 1.0, text: 'あとで' }],
    },
    {
      caption: '終わりの丸は、輪郭を太くします。',
      set: { api: 'plain', m1: 'plain', end: 'active' },
      motion: [{ do: 'ripple', on: 'end', at: 0.3 }],
    },
    {
      caption: '技術の図によく使うアイコンも、8 個足しました。',
      motion: ICONS.map(([name], i) => ({ do: 'pop', on: `i-${name}`, at: 0.2 + i * 0.15 })),
    },
  ],
});
