// シナリオ（const SCENARIO = {...} を書いた素の JS）を読み、参照切れ・設定漏れ・画面に収まるかを静的に調べる。
// ブラウザで開く前に、エンジンが止まる原因を全部ここで拾う。

const STAGE_DEFAULT = { width: 1280, height: 720 };
const GRID_DEFAULT = { top: 112, rowH: 90 };
const FOOTER_H = 34;
const EFFORT_MIN_H = 90;
const DEFAULT_W = 110, DEFAULT_H = 54;
const SIDES = new Set(['l', 'r', 't', 'b']);
const KINDS = new Set(['source', 'desk', 'tile', 'store', 'system', 'hub', 'ai', 'sink']);
const EDGE_KINDS = new Set([undefined, '', 'exception', 'loop']);
const EVENT_TYPES = new Set(['complete', 'branch', 'error']);

export function loadScenario(src, name = 'scenario') {
  let sc;
  try {
    sc = new Function(`${src}\n;return typeof SCENARIO === 'undefined' ? undefined : SCENARIO;`)();
  } catch (e) {
    throw new Error(`${name} を読めない: ${e.message}`);
  }
  if (!sc || typeof sc !== 'object') throw new Error(`${name} に const SCENARIO = { ... } が無い`);
  return sc;
}

export function validate(sc) {
  const errors = [], warnings = [];
  const err = m => errors.push(m);
  const warn = m => warnings.push(m);
  const isNum = v => typeof v === 'number' && Number.isFinite(v);
  const isRange = t => Array.isArray(t) && t.length === 2 && isNum(t[0]) && isNum(t[1]) && t[0] > 0 && t[0] <= t[1];

  const stage = { ...STAGE_DEFAULT, ...(sc.stage || {}) };
  const grid = { ...GRID_DEFAULT, ...(sc.grid || {}) };
  if (!sc.title) warn('title が無い（見出しが空になる）');

  // ---- 行 ----
  const rows = Array.isArray(sc.rows) ? sc.rows : [];
  if (!rows.length) err('rows が空');
  const rowIds = new Set();
  rows.forEach((r, i) => {
    if (!r.id) err(`rows[${i}] に id が無い`);
    else if (rowIds.has(r.id)) err(`rows の id が重複: ${r.id}`);
    rowIds.add(r.id);
    if (!r.label) warn(`行 ${r.id || i} に label が無い`);
  });

  // ---- 業務（流れ） ----
  const flows = Array.isArray(sc.flows) ? sc.flows : [];
  if (!flows.length) err('flows が空（何も流れない）');
  const flowIds = new Set();
  flows.forEach((f, i) => {
    if (!f.id) err(`flows[${i}] に id が無い`);
    else if (flowIds.has(f.id)) err(`flows の id が重複: ${f.id}`);
    flowIds.add(f.id);
    if (!isNum(f.every) || f.every <= 0) err(`業務 ${f.id}: every（発生間隔の秒）が正の数でない`);
    if (f.offset !== undefined && (!isNum(f.offset) || f.offset < 0)) err(`業務 ${f.id}: offset が 0 以上の数でない`);
    if (!f.color) warn(`業務 ${f.id}: color が無い（工数の内訳で色が出ない）`);
    if (!f.label) warn(`業務 ${f.id}: label が無い`);
  });

  // ---- 画面に収まるか ----
  const rowsH = rows.length * grid.rowH;
  if (sc.effort === false) {
    if (grid.top + rowsH > stage.height - FOOTER_H) err(`行が画面に収まらない（${rows.length} 行 × ${grid.rowH}px）。rowH を小さくする`);
  } else {
    const effortTop = grid.top + rowsH + 8;
    const effortH = stage.height - FOOTER_H - effortTop;
    if (effortH < EFFORT_MIN_H) {
      err(`工数パネルの高さが ${effortH}px しかない（${EFFORT_MIN_H}px 以上必要）。` +
        `rowH を ${Math.floor((stage.height - FOOTER_H - EFFORT_MIN_H - 8 - grid.top) / Math.max(1, rows.length))}px 以下にするか、行を減らすか、effort: false にする`);
    }
  }
  if (sc.walk?.corridorRow && !rowIds.has(sc.walk.corridorRow)) err(`walk.corridorRow の行 ${sc.walk.corridorRow} が無い`);

  // ---- 列 ----
  const cols = Array.isArray(sc.cols) ? sc.cols : [];
  if (!cols.length) err('cols が空');
  const colIds = new Set();
  const flowsWithPlan = new Set();
  cols.forEach((c, ci) => {
    const cid = c.id || `cols[${ci}]`;
    if (!c.id) err(`${cid} に id が無い`);
    else if (colIds.has(c.id)) err(`cols の id が重複: ${c.id}`);
    colIds.add(c.id);
    if (!isNum(c.left) || !isNum(c.width)) err(`列 ${cid}: left と width（px）が要る`);
    else if (c.left + c.width > stage.width - 16) warn(`列 ${cid}: 右端 ${c.left + c.width}px が画面（${stage.width - 16}px）からはみ出す`);
    const prev = cols[ci - 1];
    if (prev && isNum(prev.left) && isNum(prev.width) && isNum(c.left) && prev.left + prev.width > c.left) warn(`列 ${prev.id} と ${cid} が重なる`);

    // 場所
    const nodes = Array.isArray(c.nodes) ? c.nodes : [];
    if (!nodes.length) err(`列 ${cid}: nodes が空`);
    const nodeIds = new Set();
    const chipIds = new Set();
    let desk = null;
    nodes.forEach((n, ni) => {
      const nid = n.id || `nodes[${ni}]`;
      if (!n.id) err(`列 ${cid}: ${nid} に id が無い`);
      else if (nodeIds.has(n.id)) err(`列 ${cid}: 場所の id が重複: ${n.id}`);
      nodeIds.add(n.id);
      if (!rowIds.has(n.row)) err(`列 ${cid} の場所 ${nid}: 行 ${n.row} が無い`);
      if (!isNum(n.x)) err(`列 ${cid} の場所 ${nid}: x が数でない`);
      if (n.kind && !KINDS.has(n.kind)) warn(`列 ${cid} の場所 ${nid}: kind '${n.kind}' は未定義（${[...KINDS].join('/')}）。既定の見た目になる`);
      if (!n.label) warn(`列 ${cid} の場所 ${nid}: label が無い`);
      if (n.kind === 'desk') { if (desk) err(`列 ${cid}: 机（kind: 'desk'）が 2 つある（${desk} と ${nid}）`); desk = n.id; }
      if (n.cap !== undefined && (!isNum(n.cap) || n.cap < 1)) err(`列 ${cid} の場所 ${nid}: cap は 1 以上の数`);
      const w = n.w || DEFAULT_W;
      if (isNum(n.x) && isNum(c.width) && (n.x - w / 2 < 0 || n.x + w / 2 > c.width)) warn(`列 ${cid} の場所 ${nid}: 列の幅（0〜${c.width}px）からはみ出す（x=${n.x}, w=${w}）`);
      (n.chips || []).forEach((ch, i) => {
        if (typeof ch === 'string') return;
        if (!ch || !ch.label) err(`列 ${cid} の場所 ${nid}: chips[${i}] に label が無い`);
        if (ch && ch.id) { if (chipIds.has(ch.id)) err(`列 ${cid}: チップの id が重複: ${ch.id}`); chipIds.add(ch.id); }
      });
    });
    // 同じ行の場所の重なり
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i], b = nodes[j];
      if (a.row !== b.row || !isNum(a.x) || !isNum(b.x)) continue;
      const aw = a.w || DEFAULT_W, bw = b.w || DEFAULT_W;
      if (Math.abs(a.x - b.x) < (aw + bw) / 2) warn(`列 ${cid}: 行 ${a.row} で ${a.id} と ${b.id} が重なる`);
    }

    // 線
    const edges = Array.isArray(c.edges) ? c.edges : [];
    const edgeKeys = new Set();
    edges.forEach((e, ei) => {
      const key = `${e.from}>${e.to}`;
      if (!nodeIds.has(e.from)) err(`列 ${cid} の線 ${key}: from の場所 ${e.from} が無い`);
      if (!nodeIds.has(e.to)) err(`列 ${cid} の線 ${key}: to の場所 ${e.to} が無い`);
      if (edgeKeys.has(key)) err(`列 ${cid}: 線 ${key} が 2 本ある（同じ from→to は 1 本だけ）`);
      edgeKeys.add(key);
      if (e.fromSide && !SIDES.has(e.fromSide)) err(`列 ${cid} の線 ${key}: fromSide は l/r/t/b`);
      if (e.toSide && !SIDES.has(e.toSide)) err(`列 ${cid} の線 ${key}: toSide は l/r/t/b`);
      if (!EDGE_KINDS.has(e.kind)) warn(`列 ${cid} の線 ${key}: kind '${e.kind}' は未定義（exception / loop）`);
      if (e.labelPos && !(Array.isArray(e.labelPos) && e.labelPos.length === 2)) err(`列 ${cid} の線 ${key}: labelPos は [x, y]`);
      if (e.label && e.label.length > 24) warn(`列 ${cid} の線 ${key}: label が長い（${e.label.length} 字）。線に重なりやすい`);
    });

    // 手順
    const plans = c.plans && typeof c.plans === 'object' ? c.plans : {};
    if (!Object.keys(plans).length) err(`列 ${cid}: plans が空`);
    let staffUsed = false;
    const checkSteps = (flow, steps, depth) => {
      if (!Array.isArray(steps) || !steps.length) { err(`列 ${cid} の ${flow}: 手順が空`); return; }
      steps.forEach((s, si) => {
        const at = `列 ${cid} の ${flow} の手順 ${si + 1}${depth ? '（分岐の中）' : ''}`;
        if (!s || typeof s !== 'object') { err(`${at}: オブジェクトでない`); return; }
        const kinds = ['fly', 'sys', 'staff', 'branch', 'error', 'done'].filter(k => s[k] !== undefined);
        if (kinds.length !== 1) { err(`${at}: fly / sys / staff / branch / error / done のどれか 1 つを持つ（いま: ${kinds.join(',') || 'なし'}）`); return; }
        if (s.fly !== undefined) {
          if (!edgeKeys.has(s.fly)) err(`${at}: 線 ${s.fly} が無い（edges に from→to を足す）`);
        } else if (s.sys !== undefined) {
          const n = nodes.find(x => x.id === s.sys);
          if (!n) err(`${at}: 場所 ${s.sys} が無い`);
          else if (!n.cap) err(`${at}: 場所 ${s.sys} に cap（同時に処理できる数）が無いと、そこで止まったままになる`);
          if (!isRange(s.t)) err(`${at}: t は [最短秒, 最長秒]（0 より大きい）`);
          for (const id of s.chips || []) if (!chipIds.has(id)) err(`${at}: チップ ${id} がこの列のどの場所にも無い（chips に { id, label } で置く）`);
        } else if (s.staff !== undefined) {
          staffUsed = true;
          if (!nodeIds.has(s.staff)) err(`${at}: 場所 ${s.staff} が無い`);
          if (!isRange(s.t)) err(`${at}: t は [最短秒, 最長秒]（0 より大きい）`);
          if (!s.label) warn(`${at}: label（吹き出しの文）が無い`);
          else if (s.label.length > 22) warn(`${at}: 吹き出しが長い（${s.label.length} 字）。隣の列に食い込みやすい`);
          if (s.screens !== undefined && (!isNum(s.screens) || s.screens < 0)) err(`${at}: screens は 0 以上の数`);
        } else if (s.branch !== undefined || s.error !== undefined) {
          const p = s.branch !== undefined ? s.branch : s.error;
          if (!isNum(p) || p < 0 || p > 1) err(`${at}: 確率は 0〜1`);
          if (!nodeIds.has(s.at)) err(`${at}: at の場所 ${s.at} が無い`);
          if (!s.popup) warn(`${at}: popup（吹き出しの文）が無い`);
          checkSteps(flow, s.steps, depth + 1);
        } else if (s.done !== undefined) {
          if (!nodeIds.has(s.done)) err(`${at}: 場所 ${s.done} が無い`);
          for (const id of s.log || []) if (!chipIds.has(id)) err(`${at}: チップ ${id} がこの列のどの場所にも無い`);
          if (!depth && si !== steps.length - 1) warn(`${at}: done の後に手順があるが、done で完了するので実行されない`);
        }
      });
      if (!depth && !steps.some(s => s.done !== undefined) && !steps.some(s => (s.branch !== undefined || s.error !== undefined) && (s.steps || []).some(x => x.done !== undefined))) {
        warn(`列 ${cid} の ${flow}: done が無い（最後の手順のあと情報が残り続ける）`);
      }
    };
    for (const [flow, steps] of Object.entries(plans)) {
      if (!flowIds.has(flow)) warn(`列 ${cid}: plans.${flow} は flows に無い業務（発生しない）`);
      flowsWithPlan.add(flow);
      checkSteps(flow, steps, 0);
    }
    if (staffUsed && !desk) err(`列 ${cid}: 人の手順（staff）があるのに机（kind: 'desk'）が無い`);
    if (Array.isArray(c.agents) && c.agents.length && !desk) err(`列 ${cid}: agents がいるのに机（kind: 'desk'）が無い`);
    (c.agents || []).forEach((a, i) => {
      if (!a.name) warn(`列 ${cid}: agents[${i}] に name が無い`);
      else if (a.name.length > 4) warn(`列 ${cid}: 担当者名 '${a.name}' が長い（4 字まで。工数欄で切れる）`);
    });
    if (c.flySpeed !== undefined && (!isNum(c.flySpeed) || c.flySpeed <= 0)) err(`列 ${cid}: flySpeed は正の数`);
    if (c.walkSpeed !== undefined && (!isNum(c.walkSpeed) || c.walkSpeed <= 0)) err(`列 ${cid}: walkSpeed は正の数`);
    (c.empty || []).forEach((e, i) => { if (!rowIds.has(e.row)) err(`列 ${cid}: empty[${i}] の行 ${e.row} が無い`); });
  });
  for (const f of flows) if (f.id && !flowsWithPlan.has(f.id)) warn(`業務 ${f.id}: どの列にも plans が無い（発生しても何も起きない）`);

  // ---- 字幕 ----
  const keys = new Set();
  (sc.captions || []).forEach((r, i) => {
    const at = `captions[${i}]${r.key ? `（${r.key}）` : ''}`;
    if (!r.key) err(`${at}: key が無い`);
    else if (keys.has(r.key)) err(`${at}: key が重複`);
    keys.add(r.key);
    const triggers = ['at', 'on', 'inbox'].filter(k => r[k] !== undefined);
    if (triggers.length !== 1) err(`${at}: at / on / inbox のどれか 1 つで出す条件を決める`);
    if (r.on) {
      if (!colIds.has(r.on.col)) err(`${at}: on.col の列 ${r.on.col} が無い`);
      if (!EVENT_TYPES.has(r.on.type)) err(`${at}: on.type は complete / branch / error`);
      if (r.on.flow !== undefined && !flowIds.has(r.on.flow)) err(`${at}: on.flow の業務 ${r.on.flow} が無い`);
    }
    if (r.inbox) {
      if (!colIds.has(r.inbox.col)) err(`${at}: inbox.col の列 ${r.inbox.col} が無い`);
      if (!isNum(r.inbox.min)) err(`${at}: inbox.min は数`);
    }
    if (r.at !== undefined && !isNum(r.at)) err(`${at}: at は秒（数）`);
    if (typeof r.text !== 'string' && typeof r.text !== 'function') err(`${at}: text は文字列か関数`);
    else if (typeof r.text === 'string' && r.text.length > 70) warn(`${at}: 字幕が長い（${r.text.length} 字）。画面の下で切れる`);
  });
  if (!(sc.captions || []).length) warn('captions が無い（字幕が出ない）');

  return { errors, warnings };
}

export function summarize(sc) {
  const cols = sc.cols || [];
  return {
    rows: (sc.rows || []).length,
    flows: (sc.flows || []).length,
    cols: cols.map(c => ({ id: c.id, nodes: (c.nodes || []).length, edges: (c.edges || []).length, plans: Object.keys(c.plans || {}).length })),
    captions: (sc.captions || []).length,
  };
}
