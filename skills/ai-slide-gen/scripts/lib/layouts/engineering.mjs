// 技術資料の図の型: 構成図・フローチャート・状態遷移図・時間軸・論理ツリー・いま→変えた後・2つの流れ・案の比較（純粋関数のみ）。
// 2026-11-26 の 社内のジョブ制御ガイドで custom で描いて確かめた書き方を雛形にした。
// - 位置は画面に対する % で書く（生成側がそのとおりに置く）
// - 何度も指す箱は番号で呼び、名前は 1 回だけ「」で書く（照合の回数が合うように）
// - 指定に無い矢印を描かない・並べただけの箱をつながない（縦に並べた箱の間に矢印を足すため）
import { fail, header, isIndex, lineCount, toItem } from './helpers.mjs';

const GUARD = '人物のイラストは描かない。指定した矢印のほかに矢印を描かない。縦や横に並べた箱どうしは、指定が無ければ矢印でつながない。';
const NUMBER_NOTE = '番号は説明のためで、図には描かない。';
const TONES = ['plain', 'sol', 'hi', 'before', 'warn', 'muted'];
const r = Math.round;

function count(layout, name, list, min, max) {
  const n = Array.isArray(list) ? list.length : 0;
  if (n < min || n > max) fail(layout, `${name} は ${min}〜${max} 個にしてください（${n} 個）`);
}

// 文字の値（文字列か、文字列の配列）が空でないか
function text(layout, path, value) {
  const ok = Array.isArray(value) ? value.length > 0 && value.every((x) => typeof x === 'string' && x.trim() !== '') : typeof value === 'string' && value.trim() !== '';
  if (!ok) fail(layout, `${path} に文字がありません`);
}

// 図の要素を取り出す。文字列は { [key]: 文字列 } にし、null や名前の欠けは例外にする
function item(layout, path, it, key = 'label') {
  const obj = typeof it === 'string' ? { [key]: it } : it;
  if (obj == null || typeof obj !== 'object' || Array.isArray(obj)) fail(layout, `${path} が空か、形が違います`);
  text(layout, `${path}.${key}`, obj[key]);
  return obj;
}

function unique(layout, labels) {
  const seen = new Set();
  for (const l of labels) {
    if (seen.has(l)) fail(layout, `名前「${l}」が重複しています（矢印で指すので、名前は 1 つずつ違えてください）`);
    seen.add(l);
  }
}

// 箱の描き方（形と文字の色）。色はテーマの役割から取る
function box(layout, v, tone = 'plain') {
  if (!TONES.includes(tone)) fail(layout, `tone は ${TONES.join('・')} のどれかです（${tone}）`);
  const outline = (c, w = '細めの') => `白地に${c}の${w}輪郭線の角丸の四角`;
  return {
    plain: { shape: outline(v.n.text), text: `${v.n.text}の太字` },
    sol: { shape: `${v.p.solFill}の角丸の四角`, text: `${v.n.onSol}の太字` },
    hi: { shape: `${v.hi}の塗りの角丸の四角`, text: `${v.n.text}の太字` },
    before: { shape: outline(v.before, '太い'), text: `${v.n.text}の太字` },
    warn: { shape: outline(v.warn, '太い'), text: `${v.n.warn}の太字` },
    muted: { shape: `白地に${v.muted}の点線の輪郭の角丸の四角`, text: `${v.n.muted}の文字` },
  }[tone];
}

const cylinder = (v) => `${v.solTint}の塗りの横長の円柱（データベース）`;

// ---- 構成図 ----
function archNodes(s) {
  const nodes = [];
  s.columns.forEach((c, ci) => {
    if (c == null || typeof c !== 'object') fail('arch', `columns[${ci}] が空か、形が違います`);
    count('arch', `columns[${ci}].nodes`, c.nodes, 1, 5);
    const list = c.nodes.map((nd, ri) => item('arch', `columns[${ci}].nodes[${ri}]`, nd));
    list.forEach((nd, ri) => nodes.push({ ...nd, no: nodes.length + 1, col: ci, row: ri, rows: list.length }));
  });
  return nodes;
}

// 矢印を検証して、両端の箱（円柱は 'store'）を付ける
function archEdges(s, nodes, store) {
  count('arch', 'edges', s.edges, 1, 12);
  const find = (l) => nodes.find((n) => n.label === l) || (store && store.label === l ? 'store' : fail('arch', `edges の「${l}」という箱がありません`));
  const seen = new Set();
  return s.edges.map((e, i) => {
    if (e == null || typeof e !== 'object') fail('arch', `edges[${i}] が空か、形が違います`);
    text('arch', `edges[${i}].from`, e.from);
    text('arch', `edges[${i}].to`, e.to);
    if (e.from === e.to) fail('arch', `edges[${i}] は from と to が同じです（${e.from}）`);
    const key = `${e.from}\u0000${e.to}`;
    if (seen.has(key)) fail('arch', `edges[${i}]（${e.from} → ${e.to}）が重複しています`);
    seen.add(key);
    const reverse = s.edges.some((o) => o?.from === e.to && o?.to === e.from);
    return { ...e, a: find(e.from), b: find(e.to), reverse };
  });
}

function archDirection(a, b) {
  if (b === 'store') return '下向き';
  if (a === 'store') return '上向き';
  if (a.col !== b.col) return a.col < b.col ? '右向き' : '左向き';
  return a.row < b.row ? '下向き' : '上向き';
}

const arch = {
  title: '構成図', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'columns', 'edges'],
  body(s, v, say) {
    count('arch', 'columns', s.columns, 2, 4);
    const nodes = archNodes(s);
    const store = s.store ? item('arch', 'store', s.store) : null;
    unique('arch', [...nodes.map((n) => n.label), ...(store ? [store.label] : [])]);
    const edges = archEdges(s, nodes, store);
    const labeled = s.columns.some((c) => c.label);
    const top = labeled ? 24 : 19;
    const bottom = store ? 62 : 86;
    const colW = 92 / s.columns.length;
    const xOf = (ci) => [r(4 + ci * colW + colW * 0.12), r(4 + ci * colW + colW * 0.88)];
    const out = [...header(s, v, say, 'ARCHITECTURE'), `その下に、左から右へ ${s.columns.length} 列に箱を並べた構成図を描く。${NUMBER_NOTE}`];
    s.columns.forEach((c, ci) => {
      if (c.label) out.push(`${ci + 1} 列目の上（横幅の ${xOf(ci).join('〜')}%、上から 19〜22%）に${v.muted}の小さな文字${say(c.label)}。`);
    });
    for (const n of nodes) {
      const slot = (bottom - top) / n.rows;
      const h = Math.min(slot * 0.72, 18);
      const y0 = top + n.row * slot + (slot - h) / 2;
      const st = box('arch', v, n.tone);
      const sub = n.sub ? `、その下に小さな文字${say(n.sub)}` : '';
      const stack = n.stack ? '。同じ箱を 3 枚、トランプの束のように右下へ少しずつずらして重ね、いちばん手前の箱に文字を書く' : '';
      const note = n.note ? `。箱のすぐ下に${v.muted}の小さな文字${say(n.note)}` : '';
      out.push(`箱 ${n.no}（横幅の ${xOf(n.col).join('〜')}%、上から ${r(y0)}〜${r(y0 + h)}%）: ${st.shape}。中に${st.text}${say(n.label)}${sub}${stack}${note}。`);
    }
    if (store) {
      const cols = edges.flatMap((e) => [e.a, e.b]).filter((x) => x !== 'store').map((x) => x.col);
      const linked = edges.filter((e) => e.a === 'store' || e.b === 'store').flatMap((e) => [e.a, e.b]).filter((x) => x !== 'store').map((x) => x.col);
      const span = linked.length ? linked : cols;
      if (!span.length) fail('arch', '円柱（store）が箱とつながっていません。edges で箱と円柱をつないでください');
      const x0 = Math.max(4, xOf(Math.min(...span))[0] - 4);
      const x1 = Math.min(96, xOf(Math.max(...span))[1] + 4);
      const sub = store.sub ? `、その下に小さな文字${say(store.sub)}` : '';
      out.push(`円柱（横幅の ${x0}〜${x1}%、上から 68〜86%）: ${cylinder(v)}。中に${v.n.text}の太字${say(store.label)}${sub}。`);
    }
    for (const e of edges) {
      const ref = (x) => (x === 'store' ? '円柱' : `箱 ${x.no}`);
      const dir = archDirection(e.a, e.b);
      const where = dir === '右向き' || dir === '左向き' ? '矢印の上に' : '矢印の右に';
      const label = e.label ? `。${where}${v.n.text}の小さな文字${say(e.label)}` : '';
      const apart = e.reverse ? '（逆向きの矢印と重ならないよう、少し離して平行に描く）' : '';
      out.push(`${ref(e.a)} から${ref(e.b)} へ${e.dashed ? '点線の' : ''}矢印を 1 本（${dir}）${apart}${label}。`);
    }
    out.push(GUARD);
    return out;
  },
  review: (s) => [...s.edges.map((e) => `「${e.from}」→「${e.to}」${e.label ? `（${e.label}）` : ''}の矢印があり、向きが正しいか`), '指定に無い矢印（並べた箱どうしの矢印など）が無いか'],
};

// ---- フローチャート（縦。判定と戻りのループつき） ----
const FLOW_TYPES = ['start', 'decision', 'end'];

function flowShape(v, nd) {
  if (nd.type === 'decision') return { shape: 'ひし形', text: `${v.n.text}の太字` };
  if (nd.type === 'end') return { shape: `${v.before}の塗りの角丸の四角`, text: `${v.n.onSol}の太字` };
  if (nd.type === 'start') return { shape: `白地に${v.n.text}の太い輪郭線の角丸の四角`, text: `${v.n.text}の太字` };
  return box('flowchart', v, nd.tone);
}

function checkLoops(s, n) {
  for (const lp of s.loops || []) {
    if (!isIndex(lp.from, n) || !isIndex(lp.to, n) || lp.to >= lp.from) fail('flowchart', `loops の from・to が不正です（to は from より前の図形。1〜${n}）`);
    if (!['left', 'right'].includes(lp.side)) fail('flowchart', `loops の side は left か right です（${lp.side}）`);
  }
  if (s.exit) {
    if (!isIndex(s.exit.from, n) || !s.exit.box) fail('flowchart', `exit には from（1〜${n}）と box が要ります`);
    if ((s.loops || []).some((lp) => lp.side === 'right' && lp.from === s.exit.from)) fail('flowchart', 'exit と右側のループが同じ図形の右から出ています（ループを left にしてください）');
  }
}

const flowchart = {
  title: 'フローチャート', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'nodes'],
  body(s, v, say) {
    count('flowchart', 'nodes', s.nodes, 3, 8);
    const nodes = s.nodes.map((nd, i) => item('flowchart', `nodes[${i}]`, nd));
    const n = nodes.length;
    nodes.forEach((nd, i) => {
      if (nd.type != null && !FLOW_TYPES.includes(nd.type)) fail('flowchart', `nodes[${i}].type は ${FLOW_TYPES.join('・')} のどれかです（${nd.type}）`);
      if (nd.yes && i === n - 1) fail('flowchart', `nodes[${i}].yes は最後の図形には付けられません（下に続く矢印が無い）`);
    });
    checkLoops(s, n);
    const notes = s.notes || [];
    if (notes.length > 2) fail('flowchart', `notes は 2 個までにしてください（${notes.length} 個）`);
    const wide = notes.length === 0;
    const [x0, x1] = wide ? [36, 64] : [22, 48];
    const slot = (88 - 17) / n;
    const h = Math.min(slot * 0.7, 9);
    const out = [...header(s, v, say, 'FLOWCHART'), `その下に、上から下へ流れる縦のフローチャート。${n} 個の図形を横幅の ${x0}〜${x1}% の位置にそろえ、上から 17%〜88% の間に等間隔に並べる。${NUMBER_NOTE}`];
    nodes.forEach((nd, i) => {
      const y0 = 17 + i * slot + (slot - h) / 2;
      const st = flowShape(v, nd);
      const note = nd.note ? `。図形の${wide ? '右' : '左'}に${v.muted}の小さな文字${say(nd.note)}` : '';
      out.push(`図形 ${i + 1}（上から ${r(y0)}〜${r(y0 + h)}%）: ${st.shape}。中に${st.text}${say(nd.label)}${note}。`);
    });
    out.push(`図形 1 から図形 ${n} まで、上から順に下向きの矢印 1 本ずつでつなぐ。`);
    nodes.forEach((nd, i) => {
      if (nd.yes && i < n - 1) out.push(`図形 ${i + 1} から図形 ${i + 2} への矢印の右に小さな文字${say(nd.yes)}。`);
    });
    for (const lp of s.loops || []) {
      const side = lp.side === 'left' ? '左' : '右';
      const into = lp.side === 'left' ? '右向き' : '左向き';
      const outer = (s.loops || []).some((o) => o !== lp && o.side === lp.side && o.from - o.to < lp.from - lp.to) ? '（同じ側のループよりさらに外側を回る）' : '';
      const label = lp.label ? `。縦の部分の${side}に小さな文字${say(lp.label)}` : '';
      out.push(`戻る矢印: 図形 ${lp.from} の${side}の角から${side}へ出て、上へ曲がり${outer}、図形 ${lp.to} の${side}辺に${into}で入る矢印。矢印の先端は図形 ${lp.to} の${side}辺にある${label}。`);
    }
    if (s.exit) {
      const [e0, e1] = wide ? [70, 86] : [50, 62];
      const label = s.exit.label ? `。矢印の上に小さな文字${say(s.exit.label)}` : '';
      out.push(`図形 ${s.exit.from} の右の角から右へ伸びる矢印の先（横幅の ${e0}〜${e1}%）に、${v.before}の塗りの角丸の四角、${v.n.onSol}の太字${say(s.exit.box)}${label}。`);
    }
    out.push('ほかの図形の左右からは矢印を出さない。');
    notes.forEach((nt, i) => {
      const [y0, y1] = notes.length === 1 ? [20, 84] : [[20, 50], [56, 86]][i];
      const desc = nt.desc ? `、その下に${v.muted}の文字${say(nt.desc)}` : '';
      out.push(`右側（横幅の 66〜95%、上から ${y0}〜${y1}%）に${v.p.card}。中に${v.n.text}の太字${say(nt.title)}${desc}。`);
    });
    out.push(GUARD);
    return out;
  },
  review: (s) => {
    const nodes = s.nodes.map(toItem);
    return [
      `下向きの流れが ${nodes.map((nd) => `「${nd.label}」`).join(' → ')} の順か`,
      ...(s.loops || []).map((lp) => `「${nodes[lp.from - 1].label}」から「${nodes[lp.to - 1].label}」へ戻る矢印が${lp.side === 'left' ? '左' : '右'}側にあり、先端が戻り先にあるか`),
      ...(s.exit ? [`「${nodes[s.exit.from - 1].label}」の右から「${s.exit.box}」へ矢印が出ているか`] : []),
    ];
  },
};

// ---- 状態遷移図 ----
const SLOTS = { left: [8, 24, 30, 46], center: [42, 58, 30, 46], right: [76, 92, 30, 46], bottom: [42, 58, 66, 82], 'bottom-left': [8, 24, 66, 82], 'bottom-right': [76, 92, 66, 82] };
const SLOT_ORDER = Object.keys(SLOTS);

function placeStates(states) {
  const used = new Set();
  for (const st of states) {
    if (st.pos == null) continue;
    if (!SLOTS[st.pos] || used.has(st.pos)) fail('state', `pos は ${SLOT_ORDER.join('・')} のどれかで、重ならないようにしてください（${st.pos}）`);
    used.add(st.pos);
  }
  return states.map((st, i) => {
    const pos = st.pos ?? SLOT_ORDER.find((p) => !used.has(p));
    used.add(pos);
    return { ...st, no: i + 1, pos, box: SLOTS[pos] };
  });
}

function stateShape(v, tone = 'plain') {
  if (tone === 'plain') return { shape: `${v.surface}の塗りの角丸の四角`, text: `${v.n.text}の太字` };
  return box('state', v, tone);
}

// 同じ行で、間に別の状態がある（まっすぐ引くと間の状態を突き抜ける）
const center = (st) => [(st.box[0] + st.box[1]) / 2, (st.box[2] + st.box[3]) / 2];
function blocked(a, b, states) {
  const [ax, ay] = center(a);
  const [bx] = center(b);
  return states.some((st) => st !== a && st !== b && center(st)[1] === ay && center(st)[0] > Math.min(ax, bx) && center(st)[0] < Math.max(ax, bx));
}

function transitionLine(t, a, b, pair, v, say, states) {
  const dashed = t.dashed ? '点線の' : '';
  const [ax, ay] = [(a.box[0] + a.box[1]) / 2, (a.box[2] + a.box[3]) / 2];
  const [bx, by] = [(b.box[0] + b.box[1]) / 2, (b.box[2] + b.box[3]) / 2];
  const lead = `状態 ${a.no} から状態 ${b.no} へ、`;
  const label = (where) => (t.label ? `。${where}${v.n.text}の文字${say(t.label)}` : '');
  if (pair) {
    const first = pair === 1;
    if (ay === by) return `${lead}${first ? '上に弧' : '下に浅い弧'}を描く${dashed}矢印（${bx > ax ? '右向き' : '左向き'}）${label(first ? '弧の上に' : '弧の下に')}。`;
    return `${lead}${first ? '左側に弧' : '右側に弧'}を描く${dashed}矢印（${by > ay ? '下向き' : '上向き'}）${label(first ? '弧の左に' : '弧の右に')}。`;
  }
  if (ay === by && blocked(a, b, states)) {
    const over = ay < 50 ? '上に大きな弧（間の状態の上を越える）' : '下に大きな弧（間の状態の下を越え、上から 88% より上に収める）';
    return `${lead}${over}を描く${dashed}矢印（${bx > ax ? '右向き' : '左向き'}）${label(ay < 50 ? '弧の上に' : '弧の下に')}。`;
  }
  if (ay === by) return `${lead}まっすぐな${dashed}矢印（状態 ${a.no} の${bx > ax ? '右' : '左'}辺から状態 ${b.no} の${bx > ax ? '左' : '右'}辺へ、${bx > ax ? '右向き' : '左向き'}）${label('矢印の上に')}。`;
  if (ax === bx) return `${lead}まっすぐな${dashed}矢印（${by > ay ? '下向き' : '上向き'}）${label('矢印の右に')}。`;
  const dir = `${bx < ax ? '左' : '右'}${by < ay ? '上' : '下'}`;
  return `${lead}${dir}へ向かう${dashed}矢印${label('矢印の横に')}。`;
}

const state = {
  title: '状態遷移図', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'states', 'transitions'],
  body(s, v, say) {
    count('state', 'states', s.states, 2, 6);
    const given = s.states.map((st, i) => item('state', `states[${i}]`, st, 'name'));
    unique('state', given.map((st) => st.name));
    const states = placeStates(given);
    count('state', 'transitions', s.transitions, 1, 10);
    const find = (name) => states.find((st) => st.name === name) || fail('state', `transitions の「${name}」という状態がありません`);
    const out = [...header(s, v, say, 'STATE'), `その下に状態遷移図を描く。状態は大きな角丸の四角で、中は 2 行（上が太字の名前、下が小さな説明）。${NUMBER_NOTE}`];
    for (const st of states) {
      const sh = stateShape(v, st.tone);
      const sub = st.sub ? `、下に小さな文字${say(st.sub)}` : '';
      out.push(`状態 ${st.no}（横幅の ${st.box[0]}〜${st.box[1]}%、上から ${st.box[2]}〜${st.box[3]}%）: ${sh.shape}。中の上に${sh.text}${say(st.name)}${sub}。`);
    }
    if (s.start) {
      const t = find(s.start.to);
      const where = t.box[0] <= 24 ? `の左（横幅の 2〜5%）` : 'の上';
      const label = s.start.label ? `。丸の上に小さな文字${say(s.start.label)}` : '';
      out.push(`状態 ${t.no} ${where}に${v.n.text}の小さな塗りつぶしの丸を置き、そこから状態 ${t.no} への短い矢印${label}。`);
    }
    const key = (a, b) => `${a}→${b}`;
    const all = new Set(s.transitions.map((t) => key(t.from, t.to)));
    const seen = new Set();
    for (const [i, t] of s.transitions.entries()) {
      if (t == null || typeof t !== 'object') fail('state', `transitions[${i}] が空か、形が違います`);
      if (t.from === t.to) fail('state', `transitions[${i}] は from と to が同じです（自己ループはまだ描けません）`);
      const a = find(t.from);
      const b = find(t.to);
      const reverse = all.has(key(t.to, t.from));
      const pair = reverse ? (seen.has(key(t.to, t.from)) ? 2 : 1) : 0;
      seen.add(key(t.from, t.to));
      out.push(transitionLine(t, a, b, pair, v, say, states));
    }
    out.push(GUARD);
    return out;
  },
  review: (s) => s.transitions.map((t) => `「${t.from}」→「${t.to}」${t.label ? `（${t.label}）` : ''}の矢印の向き`),
};

// ---- 時間軸（ガントチャート風） ----
const AXIS = [20, 95];

function tickPosition(ticks, t) {
  const n = ticks.length;
  const x = r(AXIS[0] + ((AXIS[1] - AXIS[0]) * t) / (n - 1));
  const i = Math.floor(t + 1e-9);
  const f = r((t - i) * 100);
  if (f === 0 || i >= n - 1) return `${ticks[Math.min(i, n - 1)]}の目盛りの真上（画面の左から ${x}%）`;
  return `${ticks[i]}の目盛りから次の目盛りへ ${f}% 進んだ位置（画面の左から ${x}%）`;
}

function barShape(v, tone = 'sol') {
  const shapes = {
    sol: `${v.sol}の横棒`,
    hi: `${v.hi}の横棒`,
    before: `${v.before}の横棒`,
    warn: `${v.warn}を薄くした色の塗りの帯`,
    dashed: `${v.muted}の点線の横棒`,
  };
  if (!shapes[tone]) fail('gantt', `bars の tone は ${Object.keys(shapes).join('・')} のどれかです（${tone}）`);
  return shapes[tone];
}

const gantt = {
  title: '時間軸のチャート', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'ticks', 'rows'],
  body(s, v, say) {
    count('gantt', 'ticks', s.ticks, 2, 10);
    s.ticks.forEach((t, i) => text('gantt', `ticks[${i}]`, t));
    count('gantt', 'rows', s.rows, 1, 6);
    const n = s.ticks.length;
    const out = [
      ...header(s, v, say, 'TIMELINE'),
      `その下に横向きの時間軸のチャート（ガントチャート風）。時間軸: 上から 82% の高さに、横幅の ${AXIS[0]}〜${AXIS[1]}% に${v.n.text}の細い横線。軸の下に小さな文字の目盛りを ${n} 個、等間隔に置く（左から ${s.ticks.map((t) => say(t)).join('')}）。`,
      '棒の端は、目盛りの位置を基準に正確に置く。',
    ];
    const rows = s.rows.length;
    s.rows.forEach((raw, ri) => {
      const row = item('gantt', `rows[${ri}]`, raw);
      count('gantt', `rows[${ri}].bars`, row.bars, 1, 3);
      const y = rows === 1 ? 47 : r(24 + (ri * (72 - 24)) / (rows - 1));
      out.push(`行 ${ri + 1}（上から ${y}%）: 左端（横幅の 4〜18%）に${v.n.text}の太字の行名${say(row.label)}。`);
      row.bars.forEach((b) => {
        if (![b.from, b.to].every((x) => typeof x === 'number' && x >= 0 && x <= n - 1)) fail('gantt', `rows[${ri}].bars の from・to が目盛りの範囲（0〜${n - 1}）を超えています`);
        if (b.from >= b.to) fail('gantt', `rows[${ri}].bars の from は to より小さくしてください`);
        const mark = b.end === 'x' ? `。右端に${v.warn}の✕印` : '';
        const text = !b.text ? '' : b.inside ? `。帯の中に${v.n.text}の太字${say(b.text)}` : b.end === 'x' ? `、その右に小さな文字${say(b.text)}` : `。棒の上に小さな文字${say(b.text)}`;
        out.push(`　行 ${ri + 1} の${barShape(v, b.tone)}: 左端は${tickPosition(s.ticks, b.from)}、右端は${tickPosition(s.ticks, b.to)}${mark}${text}。`);
      });
    });
    out.push(GUARD);
    return out;
  },
  review: (s) => s.rows.flatMap((row) => row.bars.map((b) => `「${row.label}」の棒が ${tickPosition(s.ticks, b.from)} から ${tickPosition(s.ticks, b.to)} まで`)),
};

// ---- 論理ツリー ----
const tree = {
  title: '論理ツリー', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'root', 'branches'],
  body(s, v, say) {
    count('tree', 'branches', s.branches, 2, 5);
    text('tree', 'root', s.root);
    const branches = s.branches.map((b, i) => item('tree', `branches[${i}]`, b, 'title'));
    const k = branches.length;
    const slot = (88 - 17) / k;
    const h = Math.min(slot * 0.78, 16);
    const out = [
      ...header(s, v, say, 'REASONS'),
      `その下に、左から右へ広がる論理ツリー。左（横幅の 4〜26%、上から 38〜62%）: ${v.p.solFill}の大きな角丸の四角。中に${v.n.onSol}の太字（${lineCount(s.root)} 行）${say(s.root)}。`,
    ];
    branches.forEach((b, i) => {
      const y0 = 17 + i * slot + (slot - h) / 2;
      const note = b.note ? `、右半分に${v.muted}の小さな文字${say(b.note)}` : '';
      out.push(`枝 ${i + 1}（横幅の 34〜96%、上から ${r(y0)}〜${r(y0 + h)}%）: 白地に${v.n.text}の細めの輪郭線の横長の角丸の四角。左半分に${v.n.text}の太字${say(b.title)}${note}。`);
    });
    out.push(`左の四角の右辺から縦の線（ツリーの幹）を 1 本引き、そこから ${k} 本の横の線で枝の四角の左辺につなぐ。線は${v.n.text}の細い線で、矢印の先端は付けない。縦に並べた枝の四角どうしは線でつながない。`, GUARD);
    return out;
  },
  review: (s) => [`幹から枝が ${s.branches.length} 本出て、各枝の四角の左辺につながっているか`],
};

// ---- いま → 変えた後 ----
function deltaAfter(v, row, say, tag) {
  if (row.change === 'warn') return `白地に${v.warn}の太い輪郭線の角丸の四角、${v.n.warn}の太字${say(row.after)}`;
  if (row.change) return `白地に${v.sol}の太い輪郭線の角丸の四角、${v.n.sol}の太字${say(row.after)}。四角の右上に${v.hi}の小さなピル形ラベル、${v.n.text}の太字${tag()}`;
  return `白地に${v.muted}の輪郭線の角丸の四角、${v.n.muted}の文字${say(row.after)}`;
}

const delta = {
  title: 'いまと変えた後の対比', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'rows'],
  body(s, v, say) {
    count('delta', 'rows', s.rows, 2, 5);
    const bottom = s.banner ? 74 : 88;
    const slot = (bottom - 23) / s.rows.length;
    const tagText = s.changeTag ?? '変える';
    const tag = () => say(tagText);
    const out = [
      ...header(s, v, say, 'CHANGES'),
      `その下に ${s.rows.length} 行の対比表。表の上（上から 15〜21%）に列の見出し: 横幅の 30〜58% の中央に${v.p.beforeTag}${say(s.beforeLabel ?? 'いま')}。横幅の 66〜95% の中央に${v.p.afterTag}${say(s.afterLabel ?? '変えた後')}。`,
    ];
    s.rows.forEach((raw, i) => {
      const row = item('delta', `rows[${i}]`, raw);
      text('delta', `rows[${i}].before`, row.before);
      text('delta', `rows[${i}].after`, row.after);
      const y0 = r(23 + i * slot);
      const y1 = r(23 + (i + 1) * slot - 2);
      out.push(`行 ${i + 1}（上から ${y0}〜${y1}%）: 横長の${v.p.card}（横幅の 4〜96%）。左端（横幅の 6〜27%）に${v.n.text}の太字${say(row.label)}。中央（横幅の 30〜58%）に白地に${v.muted}の細い輪郭線の角丸の四角、${v.n.text}の太字${say(row.before)}。中央の四角から右の四角へ${v.p.arrow}（右向き）。右（横幅の 66〜95%）に${deltaAfter(v, row, say, tag)}。`);
    });
    out.push(GUARD);
    return out;
  },
  review: (s) => [`変える行（${s.rows.filter((x) => x.change).map((x) => x.label).join('・')}）だけ右の四角が強調の色で、ほかは灰色か`],
};

// ---- 2 つの流れの対比 ----
function flowStep(v, step, say, path) {
  const st = item('contrast', path, step);
  const styles = {
    plain: `白地に${v.n.text}の細めの輪郭線の角丸の四角、${v.n.text}の太字`,
    dashed: `${v.muted}の点線の輪郭の角丸の四角、${v.n.muted}の文字`,
    warn: `${v.warn}の塗りの角丸の四角、${v.n.onSol}の太字`,
    sol: `${v.p.solFill}の角丸の四角、${v.n.onSol}の太字`,
  };
  const style = styles[st.style || 'plain'];
  if (!style) fail('contrast', `steps の style は ${Object.keys(styles).join('・')} のどれかです（${st.style}）`);
  return `${style}${say(st.label)}`;
}

const contrast = {
  title: '2つの流れの対比', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'left', 'right'],
  body(s, v, say) {
    const out = [
      ...header(s, v, say, 'CONTRAST'),
      `その下に左右 2 枚の${v.p.card}（横幅の 5〜46% と 54〜95%、上から 17〜86%）。面の間に${v.p.arrow}（右向き）。各面の中に、上から下へ四角を下向きの矢印 1 本ずつでつなぐ縦の流れ図。`,
    ];
    for (const [side, tagPhrase, name] of [['left', v.p.beforeTag, '左'], ['right', v.p.afterTag, '右']]) {
      const p = item('contrast', side, s[side]);
      count('contrast', `${side}.steps`, p.steps, 2, 5);
      const steps = p.steps.map((st, i) => `${i + 1}. ${flowStep(v, st, say, `${side}.steps[${i}]`)}`).join('／');
      const note = p.note ? `。面の最下部に${v.muted}の小さな文字${say(p.note)}` : '';
      out.push(`${name}の面: 上に${tagPhrase}${say(p.label)}。四角は上から ${steps}${note}。`);
    }
    out.push(GUARD);
    return out;
  },
  review: () => ['左右とも、四角が上から順に下向きの矢印でつながっているか', '左が問題の流れ、右が直した流れの色か'],
};

// ---- 案の比較（小さな構成図つき） ----
function optionNode(v, nd, say) {
  if (nd.shape === 'store') return `白い小さな円柱${say(nd.label)}`;
  const st = box('options', v, nd.tone);
  return `${st.shape}（${st.text}）${say(nd.label)}`;
}

function optionLine(raw, i, v, say) {
  const o = item('options', `options[${i}]`, raw, 'title');
  count('options', `options[${i}].nodes`, o.nodes, 1, 4);
  const nodes = o.nodes.map((nd, j) => item('options', `options[${i}].nodes[${j}]`, nd));
  const chain = nodes
    .map((nd, j) => {
      const note = nd.note ? `（四角の下に小さな文字${say(nd.note)}）` : '';
      const arrow = j < nodes.length - 1 ? ` → 下向きの矢印${nd.edge ? `（矢印の右に小さな文字${say(nd.edge)}）` : ''} → ` : '';
      return `${optionNode(v, nd, say)}${note}${arrow}`;
    })
    .join('');
  let side = '';
  if (o.side) {
    if (!isIndex(o.side.of, nodes.length) || !o.side.label) fail('options', `options[${i}].side の of が不正です（1〜${nodes.length}）か label がありません`);
    const shape = o.side.shape === 'store' ? `${v.solTint}の塗りの小さな円柱` : '白地の小さな角丸の四角';
    const edge = o.side.edge ? `、矢印の上に小さな文字${say(o.side.edge)}` : '';
    side = `。${o.side.of} 番目の図形の右に${shape}${say(o.side.label)}。${o.side.of} 番目の図形からそれへ${o.side.dashed ? '点線の' : ''}右向きの矢印${edge}`;
  }
  const pick = o.pick ? `この面は${v.hi}の太い輪郭線で囲み、題の上に${v.hi}の小さなピル形ラベル、${v.n.text}の太字${say(o.pick)}。` : '';
  const verdict = o.verdict ? `。最下部の評価（${o.good ? v.sol : v.warn}の太字）: ${say(o.verdict)}` : '';
  return `面 ${i + 1}: ${pick}題${say(o.title)}。構成図（上から下へ）: ${chain}${side}${verdict}。`;
}

const options = {
  title: '案の比較', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'options'],
  body(s, v, say) {
    count('options', 'options', s.options, 2, 3);
    return [
      ...header(s, v, say, 'OPTIONS'),
      `その下に横に ${s.options.length} 枚の${v.p.card}（等幅、横幅の 4〜95%、上から 17〜86%）。各面の上に${v.n.text}の太字の題、中央に小さな構成図、最下部に 1 行の評価。`,
      ...s.options.map((o, i) => optionLine(o, i, v, say)),
      GUARD,
    ];
  },
  review: () => ['各面の構成図の矢印の向き', '評価の色（良い案は解決の色、悪い案は警告の色）'],
};

export const ENGINEERING = { arch, flowchart, state, gantt, tree, delta, contrast, options };
