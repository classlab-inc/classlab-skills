// 図の型: ER 図・階層図（純粋関数のみ）。書き方は engineering.mjs に合わせる。
// - 位置は画面に対する % で書き、何度も指す表・箱は番号で呼び、名前は 1 回だけ「」で書く
import { fail, header } from './helpers.mjs';
import { GUARD, NUMBER_NOTE, centers, count, item, oneOf, pill, r, text, unique } from './visual-common.mjs';

// ---- ER 図 ----
const ERD_COLS = [[4, 30], [37, 63], [70, 96]];
const ERD_ROWS = [24, 58]; // 段の上端
const POS = ['r1c1', 'r1c2', 'r1c3', 'r2c1', 'r2c2', 'r2c3'];
const CARDS = { '1:1': ['1', '1'], '1:N': ['1', 'N'], 'N:N': ['N', 'N'] };
const CHANGES = { new: '追加', changed: '変更' };

function erdEntities(s) {
  count('erd', 'entities', s.entities, 2, 6);
  const list = s.entities.map((raw, i) => {
    const e = item('erd', `entities[${i}]`, raw, 'name');
    count('erd', `entities[${i}].columns`, e.columns, 1, 6);
    e.columns.forEach((c, j) => text('erd', `entities[${i}].columns[${j}]`, c));
    if (e.pos != null && !POS.includes(e.pos)) fail('erd', `entities[${i}].pos は ${POS.join('・')} のどれかです（${e.pos}）`);
    if (e.change != null) oneOf('erd', `entities[${i}].change`, e.change, Object.keys(CHANGES));
    return e;
  });
  unique('erd', list.map((e) => e.name), '表の名前');
  unique('erd', list.filter((e) => e.pos != null).map((e) => e.pos), 'pos');
  const used = new Set(list.map((e) => e.pos).filter(Boolean));
  return list.map((e, i) => {
    const pos = e.pos ?? POS.find((p) => !used.has(p));
    used.add(pos);
    const row = Number(pos[1]) - 1;
    const col = Number(pos[3]) - 1;
    const y0 = ERD_ROWS[row];
    return { ...e, no: i + 1, pos, row, col, box: [...ERD_COLS[col], y0, y0 + 6 + 4 * e.columns.length] };
  });
}

function erdRelations(s, entities) {
  count('erd', 'relations', s.relations, 1, 8);
  const seen = new Set();
  return s.relations.map((rel, i) => {
    if (rel == null || typeof rel !== 'object') fail('erd', `relations[${i}] が空か、形が違います`);
    const find = (name) => entities.find((e) => e.name === name) || fail('erd', `relations[${i}] の「${name}」という表がありません`);
    const a = find(rel.from);
    const b = find(rel.to);
    if (a === b) fail('erd', `relations[${i}] は from と to が同じです（${rel.from}）`);
    oneOf('erd', `relations[${i}].card`, rel.card, Object.keys(CARDS));
    const key = [a.no, b.no].sort().join(':');
    if (seen.has(key)) fail('erd', `relations[${i}]（${rel.from} と ${rel.to}）が重複しています`);
    seen.add(key);
    return { ...rel, a, b };
  });
}

const endMark = (c) => (c === '1' ? '短い縦線 1 本（1 の印）' : '鳥の足（3 本に開いた線、多の印）');

function erdLine(rel, entities, v, say) {
  const { a, b } = rel;
  const [ca, cb] = CARDS[rel.card];
  let route = '横';
  if (a.row !== b.row) route = a.col === b.col ? '縦' : '折れ線';
  else if (Math.abs(a.col - b.col) === 2) {
    const between = entities.find((e) => e.row === a.row && e.col === 1);
    if (between) route = `間の表 ${between.no} を避けて、${a.row === 0 ? '下' : '上'}の段との隙間を通る折れ線`;
  }
  const label = rel.label ? `、線の中央の横に${v.n.text}の小さな文字${say(rel.label)}` : '';
  return `表 ${a.no} と表 ${b.no} を結ぶ線（${route}）: ${v.n.text}の細い線、表 ${a.no} 側の端に${endMark(ca)}、表 ${b.no} 側の端に${endMark(cb)}${label}。`;
}

const erd = {
  title: 'ER 図', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'entities', 'relations'],
  body(s, v, say) {
    const entities = erdEntities(s);
    const relations = erdRelations(s, entities);
    const out = [
      ...header(s, v, say, 'ER DIAGRAM'),
      `その下に ER 図を描く。表（エンティティ）を 3 列×2 段の決まった位置に置き、関係を線でつなぐ。線の端は鳥の足の記法（1 は短い縦線、多は 3 本に開いた鳥の足）。${NUMBER_NOTE}`,
    ];
    for (const e of entities) {
      const [x0, x1, y0, y1] = e.box;
      const frame = e.change ? `白地に${e.change === 'new' ? v.hi : v.sol}の太い輪郭線の四角` : `白地に${v.n.text}の細めの輪郭線の四角`;
      const tag = e.change ? `、四角の${pill(v, say, CHANGES[e.change])}` : '';
      out.push(`表 ${e.no}（横幅の ${x0}〜${x1}%、上から ${y0}〜${y1}%）: ${frame}、上の帯（高さ 6%）は${v.solTint}の塗りで${v.n.text}の太字${say(e.name)}、その下に 1 行ずつ${v.n.text}の小さな等幅の文字で列 ${e.columns.map((c) => say(c)).join('')}（行の間に${v.subOnDark}の細い横線）${tag}。`);
    }
    out.push(`関係の線は次の ${relations.length} 本だけ。`, ...relations.map((rel) => erdLine(rel, entities, v, say)), '線は表の辺から出し、表の上を横切らない。', GUARD);
    return out;
  },
  review: (s) => [
    ...s.relations.map((rel) => {
      const [ca, cb] = CARDS[rel.card] || [];
      const crow = [ca === 'N' ? `「${rel.from}」` : '', cb === 'N' ? `「${rel.to}」` : ''].filter(Boolean).join('と');
      return `「${rel.from}」${rel.card}「${rel.to}」: 線が表どうしを結び、${crow ? `鳥の足が${crow}側にあるか` : '両端が縦線 1 本か'}`;
    }),
    ...s.entities.filter((e) => e.change).map((e) => `「${e.name}」だけに「${CHANGES[e.change]}」の札と強調の枠があるか`),
  ],
};

// ---- 階層図 ----
const MAX_DEPTH = 3;
const MAX_NODES = 20;
const MAX_LEAVES = { down: 12, right: 10 };

function treeNodes(s) {
  text('hierarchy', 'root', s.root);
  count('hierarchy', 'children', s.children, 2, 6);
  const nodes = [{ label: s.root, depth: 0, no: 1, kids: [] }];
  const walk = (list, parent, depth, path) => {
    list.forEach((raw, i) => {
      const p = `${path}[${i}]`;
      const nd = item('hierarchy', p, raw);
      if (depth > MAX_DEPTH) fail('hierarchy', `深さは根の下 ${MAX_DEPTH} 段までです（「${parent.label}」の下の「${nd.label}」が ${depth} 段目）`);
      const node = { label: nd.label, depth, no: nodes.length + 1, kids: [] };
      nodes.push(node);
      parent.kids.push(node);
      if (nd.children != null) {
        count('hierarchy', `${p}.children`, nd.children, 0, 6);
        walk(nd.children, node, depth + 1, `${p}.children`);
      }
    });
  };
  walk(s.children, nodes[0], 1, 'children');
  if (nodes.length - 1 > MAX_NODES) fail('hierarchy', `箱は根を除いて ${MAX_NODES} 個までにしてください（${nodes.length - 1} 個）`);
  return nodes;
}

// 葉を等間隔に並べ、親は子の範囲の中央に置く（横向きの軸の位置。down は横、right は縦）
function crossPositions(nodes, dir) {
  const leaves = nodes.filter((n) => n.depth > 0 && n.kids.length === 0);
  if (leaves.length > MAX_LEAVES[dir]) fail('hierarchy', `端に並ぶ箱が多すぎます（${leaves.length} 個、上限 ${MAX_LEAVES[dir]} 個）。2 枚に分けてください`);
  const cs = dir === 'down' ? centers(leaves.length, 4, 96) : centers(leaves.length, 22, 88);
  const pos = new Map(leaves.map((l, i) => [l.no, cs[i]]));
  const place = (n) => {
    if (pos.has(n.no)) return pos.get(n.no);
    const ks = n.kids.map(place);
    const c = (ks[0] + ks[ks.length - 1]) / 2;
    pos.set(n.no, c);
    return c;
  };
  place(nodes[0]);
  return { pos, leaves: leaves.length };
}

function treeStyle(v, depth) {
  if (depth === 0) return `${v.p.solFill}の角丸の四角、中に${v.n.onSol}の太字`;
  if (depth === 1) return `${v.solTint}の塗りの角丸の四角、中に${v.n.text}の太字`;
  return `白地に${v.n.text}の細めの輪郭線の角丸の四角、中に${v.n.text}の文字`;
}

function treeBox(n, dir, tiers, cross, leaves) {
  if (dir === 'down') {
    const slot = 66 / tiers;
    const cy = 22 + (n.depth + 0.5) * slot;
    const h = Math.min(slot * 0.5, 11);
    const w = Math.min((92 / leaves) * 0.85, 20);
    const bw = n.depth === 0 ? Math.max(w, 22) : w;
    return [cross - bw / 2, cross + bw / 2, cy - h / 2, cy + h / 2];
  }
  const slot = 92 / tiers;
  const cx = 4 + (n.depth + 0.5) * slot;
  const w = Math.min(slot * 0.7, 22);
  const h = Math.min((66 / leaves) * 0.7, 10);
  return [cx - w / 2, cx + w / 2, cross - h / 2, cross + h / 2];
}

const hierarchy = {
  title: '階層図', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'root', 'children'],
  body(s, v, say) {
    const dir = oneOf('hierarchy', 'direction', s.direction ?? 'down', ['down', 'right']);
    const nodes = treeNodes(s);
    const tiers = Math.max(...nodes.map((n) => n.depth)) + 1;
    const { pos, leaves } = crossPositions(nodes, dir);
    const out = [
      ...header(s, v, say, 'TREE'),
      `その下に、${dir === 'down' ? '上から下へ' : '左から右へ'}枝分かれする階層図（${tiers} 段）を描く。${NUMBER_NOTE}`,
    ];
    for (const n of nodes) {
      const [x0, x1, y0, y1] = treeBox(n, dir, tiers, pos.get(n.no), leaves);
      out.push(`箱 ${n.no}（横幅の ${r(x0)}〜${r(x1)}%、上から ${r(y0)}〜${r(y1)}%）: ${treeStyle(v, n.depth)}${say(n.label)}。`);
    }
    const [from, to, how] = dir === 'down' ? ['下辺', '上辺', '親の下に短い縦線、子の上を結ぶ横線、各子へ短い縦線'] : ['右辺', '左辺', '親の右に短い横線、子の左を結ぶ縦線、各子へ短い横線'];
    for (const n of nodes.filter((x) => x.kids.length)) {
      out.push(`箱 ${n.no} の${from}から、${n.kids.map((k) => `箱 ${k.no}`).join('・')} の${to}へ枝分かれする線（${how}）。`);
    }
    out.push(`線は${v.n.text}の細い線で、矢印の先端は付けない。同じ段に並んだ箱どうしは線でつながない。`, GUARD);
    return out;
  },
  review: (s) => {
    const out = [];
    const walk = (label, list) => {
      const kids = (list || []).map((k) => (typeof k === 'string' ? { label: k } : k));
      if (kids.length) out.push(`「${label}」の下に ${kids.map((k) => `「${k.label}」`).join('')} がつながっているか`);
      kids.forEach((k) => walk(k.label, k.children));
    };
    walk(s.root, s.children);
    return out;
  },
};

export const VISUAL_STRUCT = { erd, hierarchy };
