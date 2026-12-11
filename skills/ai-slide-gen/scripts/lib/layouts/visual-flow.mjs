// 図の型: スイムレーン図・データフロー図（DFD）・Git のブランチ図（純粋関数のみ）。
// スイムレーンと DFD は、2026-12-03 に custom で描いて 1 回目から指定どおりになった新人ロープレ研修の図
// （社内の研修資料の 3〜6 枚目）の書き方を雛形にした。
// - レーンは上から 22%〜88% を等分し、左端 12% にレーン名
// - 箱は ①② の番号で呼び、名前は 1 回だけ「」で書く。矢印は番号で列挙する
// - 往復の 2 本は離して描き、戻りの矢印はレーンの上側か下側を通す
import { fail, header, isIndex } from './helpers.mjs';
import {
  CIRCLED, GUARD, NUMBER_NOTE, TONES, box, centers, checkLinks, count, direction, idOf, item, lineColor, oneOf, openRect, optText, pill, r, sayId, text, unique,
} from './visual-common.mjs';

// ---- スイムレーン図 ----
const SWIM_TYPES = ['process', 'decision', 'data', 'start', 'end'];
const SWIM_X = [16, 96]; // 箱を置く横幅（左端 2〜14% はレーン名）
const MAX_COLS = 8;

function swimLanes(s) {
  count('swimlane', 'lanes', s.lanes, 2, 5);
  s.lanes.forEach((l, i) => text('swimlane', `lanes[${i}]`, l));
  const lanes = [...s.lanes];
  if (s.dataLane != null) {
    text('swimlane', 'dataLane', s.dataLane);
    lanes.push(s.dataLane);
  }
  unique('swimlane', lanes, 'レーン名');
  return lanes;
}

function swimCols(s, nodes) {
  const cols = s.cols ?? Math.max(...nodes.map((n) => n.col));
  if (!isIndex(cols, MAX_COLS)) fail('swimlane', `cols は 1〜${MAX_COLS} の整数にしてください（${cols}）`);
  nodes.forEach((n, i) => {
    if (n.col > cols) fail('swimlane', `nodes[${i}].col は 1〜${cols} にしてください（${n.col}）`);
  });
  return cols;
}

function swimNodes(s, lanes) {
  count('swimlane', 'nodes', s.nodes, 2, 14);
  const nodes = s.nodes.map((raw, i) => {
    const nd = item('swimlane', `nodes[${i}]`, raw);
    const id = idOf('swimlane', `nodes[${i}].id`, nd.id);
    const li = lanes.indexOf(nd.lane);
    if (li < 0) fail('swimlane', `nodes[${i}].lane「${nd.lane}」というレーンがありません（lanes か dataLane の名前）`);
    if (!isIndex(nd.col, MAX_COLS)) fail('swimlane', `nodes[${i}].col は 1〜${MAX_COLS} の整数にしてください（${nd.col}）`);
    oneOf('swimlane', `nodes[${i}].type`, nd.type ?? 'process', SWIM_TYPES);
    oneOf('swimlane', `nodes[${i}].tone`, nd.tone ?? 'plain', TONES);
    return { ...nd, id, li, type: nd.type ?? 'process', no: i + 1, mark: CIRCLED[i] };
  });
  unique('swimlane', nodes.map((n) => n.id), 'id');
  const cells = new Map();
  for (const n of nodes) {
    const key = `${n.li}:${n.col}`;
    if (cells.has(key)) fail('swimlane', `「${cells.get(key).label}」と「${n.label}」が同じレーンの同じ列で重なります（col を変えてください）`);
    cells.set(key, n);
  }
  return nodes;
}

function swimShape(v, n) {
  if (n.type === 'decision') return { shape: `ひし形（白地に${v.n.text}の細めの輪郭線）`, text: `${v.n.text}の太字` };
  if (n.type === 'data') return { shape: openRect(v), text: `${v.n.text}の文字` };
  if (n.type === 'start') return { shape: `白地に${v.n.text}の太い輪郭線の角丸の四角`, text: `${v.n.text}の太字` };
  if (n.type === 'end') return { shape: `${v.before}の塗りの角丸の四角`, text: `${v.n.onSol}の太字` };
  return box('swimlane', v, n.tone);
}

function swimEdge(e, v, say) {
  const { a, b } = e;
  const dashed = e.dashed ? '点線の' : '';
  const label = (where) => (e.label ? `、${where}に${v.n.text}の小さな文字${say(e.label)}` : '');
  const lead = `${a.mark} から ${b.mark} へ`;
  if (e.route) {
    const side = e.route === 'above' ? '上' : '下';
    const lane = e.route === 'above' ? Math.min(a.li, b.li) : Math.max(a.li, b.li);
    return `${lead}戻りの${dashed}矢印: ${a.mark} の${side}辺から${side}へ出て、レーン ${lane + 1} の${side}側を通り、${b.mark} の${side}辺に入る（ほかの箱の上を横切らない）${label('戻りの線の横')}。`;
  }
  const apart = e.reverse && !e.reverseRouted ? '（逆向きの矢印と重ならないよう、少し離して平行に描く）' : '';
  if (a.li === b.li) return `${lead}まっすぐな${dashed}矢印（${b.col > a.col ? '右向き' : '左向き'}）${apart}${label('矢印の上')}。`;
  const down = b.li > a.li;
  if (a.col === b.col) return `${lead}レーンをまたぐ短い${dashed}矢印（${down ? '下向き' : '上向き'}）${apart}${label('矢印の右')}。`;
  const side = b.col > a.col ? '右' : '左';
  return `${lead}${dashed}折れ線の矢印: ${a.mark} の${side}辺から横へ出て、${b.mark} の真${down ? '上' : '下'}で${down ? '下' : '上'}へ曲がり、${b.mark} の${down ? '上' : '下'}辺に入る（直角に 1 回だけ曲がる）${apart}${label('矢印の横')}。`;
}

function swimTag(s, v, say) {
  if (s.variant == null) return [];
  oneOf('swimlane', 'variant', s.variant, ['asis', 'tobe']);
  const [phrase, word] = s.variant === 'asis' ? [v.p.beforeTag, 'As-Is'] : [v.p.afterTag, 'To-Be'];
  return [`見出しの右に、${phrase}${say(word)}。`];
}

const swimlane = {
  title: 'スイムレーン図', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'lanes', 'nodes', 'edges'],
  body(s, v, say) {
    const lanes = swimLanes(s);
    const nodes = swimNodes(s, lanes);
    const cols = swimCols(s, nodes);
    const edges = checkLinks('swimlane', 'edges', s.edges, (id) => nodes.find((n) => n.id === id), { min: 1, max: 14 });
    edges.forEach((e, i) => {
      if (e.route != null) oneOf('swimlane', `edges[${i}].route`, e.route, ['below', 'above']);
    });
    const routed = edges.map((e) => ({ ...e, reverseRouted: edges.some((o) => o.from === e.to && o.to === e.from && o.route != null) }));
    const laneH = 66 / lanes.length;
    const colW = (SWIM_X[1] - SWIM_X[0]) / cols;
    const out = [
      ...header(s, v, say, 'SWIMLANE'),
      ...swimTag(s, v, say),
      `その下にスイムレーン図を描く。上から 22%〜88% を横長の ${lanes.length} 本のレーンに等分する（上から順に）。レーンの境は${v.subOnDark}の細い横線。左端（横幅の 2〜14%）にレーン名を書き、箱は横幅の ${SWIM_X[0]}〜${SWIM_X[1]}% に ${cols} 列で置く。${NUMBER_NOTE}`,
    ];
    lanes.forEach((l, i) => {
      const data = s.dataLane != null && i === lanes.length - 1 ? `、このレーンの面は${v.ghost}の塗り（データのレーン）` : '';
      out.push(`レーン ${i + 1}（上から ${r(22 + i * laneH)}〜${r(22 + (i + 1) * laneH)}%）: 左端（横幅の 2〜14%）に${v.n.text}の太字のレーン名${say(l)}（縦の中央にそろえる）${data}。`);
    });
    const w = Math.min(colW * 0.8, 14);
    const h = Math.min(laneH * 0.55, 10);
    for (const n of nodes) {
      const cx = SWIM_X[0] + (n.col - 0.5) * colW;
      const cy = 22 + (n.li + 0.5) * laneH;
      const bw = n.type === 'decision' ? w * 0.8 : w;
      const st = swimShape(v, n);
      const changed = n.changed ? `、箱の${pill(v, say, s.changeTag ?? '変わる')}` : '';
      out.push(`${n.mark}（レーン ${n.li + 1}、横幅の ${r(cx - bw / 2)}〜${r(cx + bw / 2)}%、上から ${r(cy - h / 2)}〜${r(cy + h / 2)}%）: ${st.shape}、中に${st.text}${say(n.label)}${changed}。`);
    }
    out.push(`矢印は次の ${edges.length} 本だけ。`, ...routed.map((e) => swimEdge(e, v, say)));
    out.push('箱の中の文字は 1 行か 2 行で、はみ出さない大きさにする。', GUARD);
    return out;
  },
  review: (s) => {
    const label = (id) => s.nodes.find((n) => String(n.id) === String(id))?.label;
    const lanes = [...s.lanes, ...(s.dataLane != null ? [s.dataLane] : [])];
    return [
      ...lanes.map((l) => `「${l}」のレーンに ${s.nodes.filter((n) => n.lane === l).map((n) => `「${n.label}」`).join('') || '箱なし'} があり、ほかのレーンの箱が混ざっていないか`),
      ...s.edges.map((e) => `「${label(e.from)}」→「${label(e.to)}」${e.label ? `（${e.label}）` : ''}の矢印があり、向きが正しいか`),
      '指定に無い矢印（隣の箱どうしの矢印など）が無いか',
    ];
  },
};

// ---- データフロー図（DFD） ----
const DFD0_SLOTS = {
  1: [[4, 24, 49, 61]],
  2: [[4, 24, 49, 61], [76, 96, 49, 61]],
  3: [[4, 24, 26, 38], [4, 24, 72, 84], [76, 96, 49, 61]],
  4: [[4, 24, 26, 38], [76, 96, 26, 38], [4, 24, 72, 84], [76, 96, 72, 84]],
};
const ASPECT = 16 / 9; // 画面の横幅 1% は高さの 16/9 %（円を正円にする）

function dfdParts(s) {
  const level = s.level ?? 0;
  if (![0, 1].includes(level)) fail('dfd', `level は 0 か 1 です（${s.level}）`);
  if (!Array.isArray(s.processes)) fail('dfd', 'processes がありません');
  if (level === 0 && s.processes.length !== 1) fail('dfd', `level 0 の processes は 1 個にしてください（${s.processes.length} 個）`);
  if (level === 1) count('dfd', 'processes', s.processes, 2, 7);
  const processes = s.processes.map((raw, i) => {
    const p = item('dfd', `processes[${i}]`, raw);
    const id = level === 0 && p.id == null ? '0' : idOf('dfd', `processes[${i}].id`, p.id);
    return { ...p, id, kind: 'process', name: `円 ${i + 1}`, i };
  });
  count('dfd', 'externals', s.externals, 1, 4);
  const externals = s.externals.map((raw, i) => ({ ...item('dfd', `externals[${i}]`, raw), kind: 'external', name: `四角 ${i + 1}`, i }));
  count('dfd', 'stores', s.stores, 0, level === 1 ? 4 : 99);
  if (level === 0 && s.stores?.length) fail('dfd', 'stores は level 1 で使います（level 0 の文脈図には描かない）');
  const stores = (s.stores ?? []).map((raw, i) => {
    const st = item('dfd', `stores[${i}]`, raw);
    return { ...st, id: idOf('dfd', `stores[${i}].id`, st.id), kind: 'store', name: `保管 ${i + 1}`, i };
  });
  unique('dfd', [...processes.map((p) => p.id), ...stores.map((x) => x.id), ...externals.map((x) => x.label)], 'id・名前');
  return { level, processes, externals, stores };
}

function placeDfd(level, { processes, externals, stores }) {
  if (level === 0) {
    const w = 20;
    processes[0].box = [40, 60, 55 - (w * ASPECT) / 2, 55 + (w * ASPECT) / 2];
    externals.forEach((x, i) => { x.box = DFD0_SLOTS[externals.length][i]; });
    return;
  }
  const row = (list, y0, y1, maxW) => {
    const xs = centers(list.length, 4, 96);
    const bw = Math.min((92 / list.length) * 0.7, maxW);
    list.forEach((x, i) => { x.box = [xs[i] - bw / 2, xs[i] + bw / 2, y0, y1]; });
  };
  row(externals, 23, 33, 20);
  const xs = centers(processes.length, 4, 96);
  const w = Math.min((92 / processes.length) * 0.75, 13);
  processes.forEach((p, i) => { p.box = [xs[i] - w / 2, xs[i] + w / 2, 54 - (w * ASPECT) / 2, 54 + (w * ASPECT) / 2]; });
  row(stores, 76, 84, 24);
}

const mid = (bx) => [(bx[0] + bx[1]) / 2, (bx[2] + bx[3]) / 2];
const where = (bx) => `横幅の ${r(bx[0])}〜${r(bx[1])}%、上から ${r(bx[2])}〜${r(bx[3])}%`;

function dfdFlow(f, v, say) {
  const { a, b } = f;
  const dashed = f.dashed ? '点線の' : '';
  const label = f.label ? `、矢印の横に${v.n.text}の小さな文字${say(f.label)}` : '';
  const lead = `${a.name} から${b.name} へ${dashed}`;
  const [ax, ay] = mid(a.box);
  const [bx, by] = mid(b.box);
  const sameRow = a.kind === 'process' && b.kind === 'process' && Math.abs(ay - by) < 1;
  if (sameRow && Math.abs(a.i - b.i) > 1) return `${lead}円の上を越える大きな弧の矢印（間の円の上を通り、${bx > ax ? '右向き' : '左向き'}に入る）${label}。`;
  const dir = direction(ax, ay, bx, by);
  const vertical = dir === '下向き' || dir === '上向き';
  const apart = f.reverse ? `（${a.name} と${b.name} の間の往復の 2 本は、重ならないよう${vertical ? '左右' : '上下'}に離して平行に描く）` : '';
  return `${lead}まっすぐな矢印（${dir}）${apart}${label}。`;
}

const dfd = {
  title: 'データフロー図', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'processes', 'externals', 'flows'],
  body(s, v, say, sayOptional) {
    const parts = dfdParts(s);
    const { level, processes, externals, stores } = parts;
    const find = (key) => processes.find((p) => p.id === key) || stores.find((x) => x.id === key) || externals.find((x) => x.label === key);
    const flows = checkLinks('dfd', 'flows', s.flows, find, { min: 1, max: 12 });
    flows.forEach((f, i) => {
      if (f.a.kind !== 'process' && f.b.kind !== 'process') fail('dfd', `flows[${i}]（${f.from} → ${f.to}）は、どちらかの端をプロセス（円）にしてください`);
    });
    placeDfd(level, parts);
    const plan = level === 0
      ? 'DFD（データフロー図）の文脈図を描く。プロセスを中央に大きな円で 1 つ、外部実体を四角で周りに置く。'
      : 'DFD（データフロー図）を描く。外部実体を上段に四角で、プロセスを中段に円で左から右へ一列に、データストアを下段に左右が開いた横長の長方形で置く。';
    const out = [...header(s, v, say, 'DFD'), `その下に${plan}${NUMBER_NOTE}`];
    for (const p of processes) {
      out.push(`${p.name}（${where(p.box)}）: 正円（${v.solTint}の塗り、${v.n.text}の細い輪郭線）、円の上部に${v.n.text}の小さな太字${sayId(p.id, say, sayOptional)}、その下に${v.n.text}の太字${say(p.label)}。`);
    }
    for (const x of externals) out.push(`${x.name}（${where(x.box)}）: 白地に${v.n.text}の細めの輪郭線の四角（角は丸めない）、中に${v.n.text}の太字${say(x.label)}。`);
    for (const x of stores) {
      out.push(`${x.name}（${where(x.box)}）: ${openRect(v)}、左端に短い縦の仕切り線、仕切りの左に${v.n.text}の太字${sayId(x.id, say, sayOptional)}、右に${v.n.text}の文字${say(x.label)}。`);
    }
    out.push(`データの流れは矢印で、次の ${flows.length} 本だけを描く。`, ...flows.map((f) => dfdFlow(f, v, say)));
    out.push('隣り合う円どうしを矢印以外の線でつながない。', GUARD);
    return out;
  },
  review: (s) => {
    const name = (key) => s.processes.find((p) => String(p.id ?? '0') === String(key))?.label ?? (s.stores || []).find((x) => String(x.id) === String(key))?.label ?? key;
    return [
      ...s.flows.map((f) => `「${name(f.from)}」→「${name(f.to)}」${f.label ? `（${f.label}）` : ''}の矢印があり、向きが正しいか`),
      'プロセスは円、外部実体は四角、データストアは左右が開いた長方形になっているか',
    ];
  },
};

// ---- Git のブランチ図 ----
const GIT_TYPES = ['commit', 'branch', 'merge', 'tag'];
const DEFAULT_LINE_TONES = ['before', 'sol', 'hi', 'warn', 'muted'];
const GIT_X = [22, 94];

function gitBranches(s, v) {
  count('gitgraph', 'branches', s.branches, 2, 5);
  const branches = s.branches.map((raw, i) => {
    const b = item('gitgraph', `branches[${i}]`, raw, 'name');
    return { ...b, no: i + 1, color: lineColor('gitgraph', v, b.tone ?? DEFAULT_LINE_TONES[i]) };
  });
  unique('gitgraph', branches.map((b) => b.name), 'ブランチ名');
  return branches;
}

// 出来事を時間順に検証する（分かれる前のブランチに積まない・同じブランチどうしを合流しない）
function gitEvents(s, branches) {
  count('gitgraph', 'events', s.events, 2, 16);
  const find = (path, name) => branches.find((b) => b.name === name) || fail('gitgraph', `${path} の「${name}」というブランチがありません`);
  const branched = new Set(s.events.filter((e) => e?.type === 'branch').map((e) => e.branch));
  const started = new Set(branches.filter((b) => !branched.has(b.name)).map((b) => b.name));
  return s.events.map((e, i) => {
    const path = `events[${i}]`;
    if (e == null || typeof e !== 'object') fail('gitgraph', `${path} が空か、形が違います`);
    oneOf('gitgraph', `${path}.type`, e.type, GIT_TYPES);
    const b = find(`${path}.branch`, e.branch);
    const from = ['branch', 'merge'].includes(e.type) ? find(`${path}.from`, e.from) : null;
    if (from && from === b) fail('gitgraph', `${path} は branch と from が同じです（${e.branch}）`);
    if (e.type === 'branch') {
      if (started.has(b.name)) fail('gitgraph', `${path}: 「${b.name}」はもう始まっています`);
      if (!started.has(from.name)) fail('gitgraph', `${path}: 「${from.name}」はまだ分かれる前です（先に type: branch で分けてください）`);
      started.add(b.name);
    } else {
      for (const x of [b, from].filter(Boolean)) if (!started.has(x.name)) fail('gitgraph', `${path}: 「${x.name}」はまだ分かれる前です（先に type: branch で分けてください）`);
    }
    if (e.type === 'tag') text('gitgraph', `${path}.label`, e.label);
    else optText('gitgraph', `${path}.label`, e.label);
    return { ...e, no: i + 1, b, from, x: r(GIT_X[0] + ((GIT_X[1] - GIT_X[0]) * i) / (s.events.length - 1)) };
  });
}

function gitLine(b, y, events, v, say) {
  const touches = events.filter((e) => e.b === b || e.from === b);
  const start = events.find((e) => e.type === 'branch' && e.b === b);
  const x0 = start ? start.x : 20;
  const x1 = start ? Math.max(...touches.map((e) => e.x)) : 96;
  return `線 ${b.no}（上から ${y}%）: 横幅の ${x0}〜${x1}% に${b.color}の太い横線、左端（横幅の 2〜18%）の線と同じ高さに${v.n.text}の等幅の太字${say(b.name)}。`;
}

function gitEvent(e, v, say) {
  const label = e.label && e.type !== 'tag' ? `、丸の下に${v.n.text}の小さな文字${say(e.label)}` : '';
  const head = `点 ${e.no}（横幅の ${e.x}%、線 ${e.b.no} の上）: `;
  if (e.type === 'branch') return `${head}線 ${e.from.no} から線 ${e.b.no} へ、直前の点のすぐ右で斜めに分かれる線を引き、線 ${e.b.no} の始まりに${e.b.color}の塗りの小さな丸${label}。`;
  if (e.type === 'merge') return `${head}線 ${e.from.no} から線 ${e.b.no} へ、線 ${e.from.no} の最後の点から斜めに合流する線を引き、合流点に${e.b.color}の太い輪郭の丸${label}。`;
  if (e.type === 'tag') return `${head}${e.b.color}の塗りの小さな丸、丸のすぐ上に${v.hi}の小さなタグ形の札、中に${v.n.text}の太字${say(e.label)}。`;
  return `${head}${e.b.color}の塗りの小さな丸${label}。`;
}

const gitgraph = {
  title: 'Git のブランチ図', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'branches', 'events'],
  body(s, v, say) {
    const branches = gitBranches(s, v);
    const events = gitEvents(s, branches);
    const notes = s.notes ?? [];
    count('gitgraph', 'notes', notes, 0, 5);
    notes.forEach((nt, i) => {
      if (!isIndex(nt?.at, events.length)) fail('gitgraph', `notes[${i}].at は events の番号（1〜${events.length}）にしてください（${nt?.at}）`);
      text('gitgraph', `notes[${i}].text`, nt.text);
    });
    const ys = branches.map((_, i) => r(38 + (i * 40) / (branches.length - 1)));
    const out = [
      ...header(s, v, say, 'GIT'),
      `その下に Git のブランチ図を描く。ブランチは上から順に横の線、出来事は左から時間順に ${events.length} 個の点を等間隔に置く（横幅の ${GIT_X[0]}〜${GIT_X[1]}%）。${NUMBER_NOTE}`,
      ...branches.map((b, i) => gitLine(b, ys[i], events, v, say)),
      ...events.map((e) => gitEvent(e, v, say)),
      ...notes.map((nt) => `点 ${nt.at} の上（上から 23〜30%）に${v.p.card}の小さな札、中に${v.n.text}の小さな文字${say(nt.text)}、札から点 ${nt.at} へ${v.muted}の細い縦の点線。`),
      '分かれる線と合流する線のほかに、線どうしをつながない。',
      GUARD,
    ];
    return out;
  },
  review: (s) => [
    `点が左から ${s.events.length} 個、等間隔に並んでいるか`,
    ...s.events.filter((e) => e.type === 'branch').map((e) => `「${e.branch}」が「${e.from}」から分かれているか`),
    ...s.events.filter((e) => e.type === 'merge').map((e) => `「${e.from}」が「${e.branch}」に合流しているか`),
    ...(s.notes || []).map((nt) => `札「${nt.text}」が ${nt.at} 番目の点の上にあるか`),
  ],
};

export const VISUAL_FLOW = { swimlane, dfd, gitgraph };
