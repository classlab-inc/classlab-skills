// 図の型: 業務の全体像（資料の地図）・カスタマージャーニー・画面の略図（純粋関数のみ）。
// overview と journey は url を持つ箱にリンクの印だけを描き、links(s) で { label, url } を返す（仕上げで PDF のリンクにする）。
import { fail, header, isIndex } from './helpers.mjs';
import { GUARD, centers, checkUrl, count, item, linkMark, oneOf, r, text, unique } from './visual-common.mjs';

// ---- 業務の全体像 ----
const ROW_MAX = 10;
const ONE_ROW = { band: [32, 78], box: [45, 61] };
const TWO_ROWS = [{ band: [23, 53], box: [32, 44] }, { band: [57, 87], box: [66, 78] }];

function overviewGroups(s) {
  count('overview', 'groups', s.groups, 1, 5);
  let no = 0;
  const groups = s.groups.map((raw, gi) => {
    const g = item('overview', `groups[${gi}]`, raw);
    if (!Array.isArray(g.steps) || g.steps.length === 0) fail('overview', `groups[${gi}].steps に箱がありません`);
    const steps = g.steps.map((st, j) => {
      const x = item('overview', `groups[${gi}].steps[${j}]`, st);
      if (x.url != null && x.url !== '') checkUrl('overview', `groups[${gi}].steps[${j}]`, x.url);
      no += 1;
      return { ...x, no, gi };
    });
    return { ...g, steps, no: gi + 1 };
  });
  if (no < 4 || no > 20) fail('overview', `箱（steps）の合計は 4〜20 個にしてください（${no} 個）`);
  return groups;
}

// 1 段目の箱の数。11 個以上は 2 段にし、なるべくグループの切れ目で折り返す
function firstRow(groups, n) {
  if (n <= ROW_MAX) return n;
  let acc = 0;
  let best = null;
  for (const g of groups.slice(0, -1)) {
    acc += g.steps.length;
    const fits = acc <= ROW_MAX && n - acc <= ROW_MAX && Math.min(acc, n - acc) >= Math.floor(n / 2) - 2;
    if (fits && (best == null || Math.abs(acc - n / 2) < Math.abs(best - n / 2))) best = acc;
  }
  return best ?? Math.ceil(n / 2);
}

function stepExtras(st, v, say) {
  const note = st.note ? `、その下に${v.muted}の小さな文字${say(st.note)}` : '';
  const who = st.who ? `、箱のすぐ下に${v.muted}の小さな文字${say(st.who)}` : '';
  const link = st.url ? `、箱の右上に${linkMark(v)}` : '';
  return { note, who, link };
}

function overviewFlow(groups, v, say, sayOptional) {
  const steps = groups.flatMap((g) => g.steps);
  const n = steps.length;
  const b = firstRow(groups, n);
  const rows = b === n ? [ONE_ROW] : TWO_ROWS;
  const slot = 92 / Math.max(b, n - b);
  const at = (st) => {
    const row = st.no <= b ? 0 : 1;
    const k = row === 0 ? st.no - 1 : st.no - 1 - b;
    const x0 = 4 + k * slot + slot * 0.13;
    return { row, x0, x1: x0 + slot * 0.74 };
  };
  const wrap = rows.length === 2 ? '2 段に（1 段目の右端まで来たら、2 段目の左端から左から右へ続ける）' : '1 列に';
  const out = [`その下に業務の全体像を描く。${n} 個の箱を左から右へ ${wrap}並べ、グループごとに薄い面の帯で囲む。箱の左上の数字は左から右への通し番号。`];
  for (const g of groups) {
    for (const row of [...new Set(g.steps.map((st) => at(st).row))]) {
      const xs = g.steps.filter((st) => at(st).row === row).map(at);
      const [y0, y1] = rows[row].band;
      const span = `横幅の ${r(xs[0].x0 - slot * 0.08)}〜${r(xs[xs.length - 1].x1 + slot * 0.08)}%、上から ${y0}〜${y1}%`;
      const first = at(g.steps[0]).row === row;
      out.push(first
        ? `帯 ${g.no}（${span}）: ${v.ghost}の塗りの角丸の横長の面（輪郭線なし、箱の後ろに敷く）、面の上部の左に${v.n.text}の太字${say(g.label)}。`
        : `帯 ${g.no} の続き（${span}）: 帯 ${g.no} と同じ面（名前は書かない）。`);
    }
  }
  for (const st of steps) {
    const { row, x0, x1 } = at(st);
    const [y0, y1] = rows[row].box;
    const { note, who, link } = stepExtras(st, v, say);
    out.push(`箱 ${st.no}（横幅の ${r(x0)}〜${r(x1)}%、上から ${y0}〜${y1}%）: 白地に${v.n.text}の細めの輪郭線の角丸の四角、中に${v.n.text}の太字${say(st.label)}${note}、箱の左上の角に${v.sol}の小さな丸と${v.n.onSol}の太字の数字${sayOptional(String(st.no))}${who}${link}。`);
  }
  const chain = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => `箱 ${from + i}`).join(' → ');
  if (rows.length === 1) out.push(`矢印: ${chain(1, n)} の順に、隣の箱どうしを${v.n.text}の細い右向きの矢印 1 本ずつでつなぐ（帯をまたぐところも同じ）。`);
  else {
    out.push(`矢印: 1 段目は ${chain(1, b)}、2 段目は ${chain(b + 1, n)} の順に、隣の箱どうしを${v.n.text}の細い右向きの矢印 1 本ずつでつなぐ。`);
    out.push(`箱 ${b} から箱 ${b + 1} へは、箱 ${b} の下辺から下へ出て、2 段目の帯の上を左へ戻り、2 段目の左端の箱 ${b + 1} の上辺に入る折り返す矢印 1 本。`);
  }
  return out;
}

function overviewMap(groups, v, say) {
  groups.forEach((g, gi) => {
    if (g.steps.length > 6) fail('overview', `mode map の groups[${gi}].steps は 6 個までにしてください（${g.steps.length} 個）`);
  });
  const slot = 92 / groups.length;
  const out = [`その下に資料の地図を描く。左から右へ ${groups.length} 本の縦長の帯（章）を並べ、各帯の中に中身の札を上から下へ並べる。札どうしは矢印でつながない。`];
  for (const g of groups) {
    const x0 = 4 + (g.no - 1) * slot + slot * 0.04;
    const x1 = x0 + slot * 0.78;
    out.push(`帯 ${g.no}（横幅の ${r(x0)}〜${r(x1)}%、上から 23〜87%）: ${v.ghost}の塗りの角丸の縦長の面（輪郭線なし）、面の上部に${v.n.text}の太字${say(g.label)}。`);
    const cell = 54 / g.steps.length;
    const h = Math.min(cell * 0.8, 9);
    g.steps.forEach((st, j) => {
      const y0 = 32 + j * cell + (cell - h) / 2;
      const note = st.note ? `、その下に${v.muted}の小さな文字${say(st.note)}` : '';
      const who = st.who ? `、札の下端の右に${v.muted}の小さな文字${say(st.who)}` : '';
      const link = st.url ? `、札の右上に${linkMark(v)}` : '';
      out.push(`帯 ${g.no} の札 ${j + 1}（横幅の ${r(x0 + 1)}〜${r(x1 - 1)}%、上から ${r(y0)}〜${r(y0 + h)}%）: 白地に${v.n.text}の細めの輪郭線の角丸の四角、中に${v.n.text}の文字${say(st.label)}${note}${who}${link}。`);
    });
  }
  for (let i = 1; i < groups.length; i++) out.push(`帯 ${i} から帯 ${i + 1} へ、帯の間の隙間に${v.p.arrow}（右向き）を 1 本。`);
  return out;
}

const linkList = (pairs) => pairs.filter(([, url]) => typeof url === 'string' && url !== '').map(([label, url]) => ({ label, url }));

const overview = {
  title: '業務の全体像', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'groups'],
  body(s, v, say, sayOptional) {
    const mode = oneOf('overview', 'mode', s.mode ?? 'flow', ['flow', 'map']);
    const groups = overviewGroups(s);
    const head = header(s, v, say, 'OVERVIEW');
    const body = mode === 'map' ? overviewMap(groups, v, say) : overviewFlow(groups, v, say, sayOptional);
    return [...head, ...body, GUARD];
  },
  review: (s) => {
    const steps = (s.groups || []).flatMap((g) => (g.steps || []).map((st) => (typeof st === 'string' ? { label: st } : st)));
    const linked = steps.filter((st) => st.url).map((st) => `「${st.label}」`);
    const flow = s.mode === 'map'
      ? [`章の帯が左から ${s.groups.map((g) => `「${g.label}」`).join('')} の順に並び、矢印が章から章へだけあるか`, '札どうしが矢印でつながっていないか']
      : [`箱が 1〜${steps.length} の順に左から右へ並び（2 段のときは 2 段目も左から）、隣どうしだけが矢印でつながっているか`, ...s.groups.map((g) => `帯「${g.label}」が ${(g.steps || []).length} 個の箱を囲んでいるか`)];
    return [...flow, ...(linked.length ? [`リンクの印が ${linked.join('')} だけにあり、URL の文字が描かれていないか`] : [])];
  },
  links: (s) => linkList((s.groups || []).flatMap((g) => (g.steps || []).filter((st) => st && typeof st === 'object').map((st) => [st.label, st.url]))),
};

// ---- カスタマージャーニー ----
const JOURNEY_X = [18, 96];

function journeyCheck(s) {
  count('journey', 'stages', s.stages, 3, 6);
  s.stages.forEach((st, i) => text('journey', `stages[${i}]`, st));
  const n = s.stages.length;
  count('journey', 'rows', s.rows, 2, 4);
  const rows = s.rows.map((raw, i) => {
    const row = item('journey', `rows[${i}]`, raw);
    if (!Array.isArray(row.cells) || row.cells.length !== n) fail('journey', `rows[${i}].cells は段の数（${n} 個）と同じ数にしてください（空のセルは ""）`);
    row.cells.forEach((c, j) => {
      if (typeof c !== 'string') fail('journey', `rows[${i}].cells[${j}] は文字列にしてください（空は ""）`);
    });
    return row;
  });
  if (s.highlight != null && !isIndex(s.highlight, n)) fail('journey', `highlight は段の番号（1〜${n}）にしてください（${s.highlight}）`);
  if (s.urls != null) {
    if (!Array.isArray(s.urls) || s.urls.length !== n) fail('journey', `urls は段の数（${n} 個）と同じ数にしてください（無い段は ""）`);
    s.urls.forEach((u, i) => {
      if (u != null && u !== '') checkUrl('journey', `urls[${i}]`, u);
    });
  }
  return rows;
}

const journey = {
  title: 'カスタマージャーニー', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'stages', 'rows'],
  body(s, v, say) {
    const rows = journeyCheck(s);
    const n = s.stages.length;
    const slot = (JOURNEY_X[1] - JOURNEY_X[0]) / n;
    const xs = (i) => [r(JOURNEY_X[0] + i * slot), r(JOURNEY_X[0] + (i + 1) * slot)];
    const out = [
      ...header(s, v, say, 'JOURNEY'),
      `その下にカスタマージャーニーの表を描く。上の段（上から 23〜31%）に、左から右へ ${n} 個の矢羽根形（右向きの五角形）を隙間なく並べ、その下に ${rows.length} 行を置く。`,
    ];
    s.stages.forEach((st, i) => {
      const on = s.highlight === i + 1;
      const fill = on ? `${v.p.solFill}の矢羽根形` : `${v.before}の塗りの矢羽根形`;
      const link = s.urls?.[i] ? `、矢羽根の右上に${linkMark(v)}` : '';
      out.push(`段 ${i + 1}（横幅の ${xs(i).join('〜')}%）: ${fill}、中に${v.n.onSol}の太字${say(st)}${link}。`);
    });
    if (s.highlight) {
      const [x0, x1] = xs(s.highlight - 1);
      out.push(`段 ${s.highlight} の列全体（横幅の ${x0}〜${x1}%、上から 23〜88%）を${v.hi}の太い輪郭線の角丸の縦長の枠で囲む（強調の段）。`);
    }
    const rowH = (88 - 33) / rows.length;
    rows.forEach((row, i) => {
      const y0 = r(33 + i * rowH);
      const y1 = r(33 + (i + 1) * rowH - 1.5);
      const cells = row.cells.map((c, j) => (c.trim() === '' ? `段 ${j + 1} の下は何も描かない` : `段 ${j + 1} の下に${say(c)}`)).join('、');
      out.push(`行 ${i + 1}（上から ${y0}〜${y1}%）: 左端（横幅の 4〜16%）に${v.n.text}の太字${say(row.label)}、行の下の境に${v.subOnDark}の細い横線。各段の真下（段と同じ横幅）に${v.n.text}の小さな文字で、${cells}。`);
    });
    out.push(GUARD);
    return out;
  },
  review: (s) => [
    `段が左から ${s.stages.map((st) => `「${st}」`).join('')} の順に並んでいるか`,
    '各行の文字が、指定した段の真下にあるか（空のセルに文字を足していないか）',
    ...(s.highlight ? [`段「${s.stages[s.highlight - 1]}」だけが強調されているか`] : []),
    ...(s.urls?.some((u) => u) ? ['リンクの印が url のある段だけにあり、URL の文字が描かれていないか'] : []),
  ],
  links: (s) => linkList((s.stages || []).map((st, i) => [st, s.urls?.[i]])),
};

// ---- 画面の略図 ----
const DEVICES = {
  browser: { name: 'ブラウザ', frame: [4, 60, 23, 87], content: [4, 60, 28, 87], panel: [64, 96], chrome: '上端（上から 23〜28%）に、左に小さな丸 3 つとアドレス欄の形の帯（文字は描かない）' },
  phone: { name: 'スマートフォン', frame: [22, 40, 23, 87], content: [22, 40, 27, 84], panel: [46, 96], chrome: '角の大きく丸い縦長の枠、上端に小さな切り欠き' },
};
const PRESETS = ['header', 'left', 'main', 'right', 'footer'];
const KINDS = ['nav', 'table', 'form', 'button', 'card', 'chart', 'list', 'text'];

function kindText(v, kind) {
  return {
    nav: `${v.ghost}の塗りの横長の帯に、${v.subOnDark}の短い横棒をメニューのように 4 本並べる`,
    table: `${v.subOnDark}の細い線の格子の表（見出しの行は${v.ghost}の塗り、5 行ほど）`,
    form: `${v.subOnDark}の細い輪郭の入力欄を縦に 3 つ（各欄の上に${v.ghost}の短い横棒）`,
    button: `${v.sol}の塗りの角丸のボタンの形`,
    card: `${v.ghost}の塗りの角丸のカードを 2〜3 枚並べる`,
    chart: `${v.ghost}の面に${v.subOnDark}の棒グラフの形（棒 5 本）`,
    list: `${v.subOnDark}の横線で区切った行を 5 行（各行に${v.ghost}の短い横棒）`,
    text: `${v.ghost}の太い横棒を 3〜4 本（文字の代わり）`,
  }[kind];
}

// 領域の位置（画面の中の %: [x, y, w, h]）
function areaRect(path, pos, presets) {
  if (PRESETS.includes(pos)) {
    const top = presets.has('header') ? 12 : 0;
    const bottom = presets.has('footer') ? 90 : 100;
    const lw = presets.has('left') ? 22 : 0;
    const rw = presets.has('right') ? 22 : 0;
    return {
      header: [0, 0, 100, 12], footer: [0, 90, 100, 10], left: [0, top, 22, bottom - top], right: [78, top, 22, bottom - top], main: [lw, top, 100 - lw - rw, bottom - top],
    }[pos];
  }
  const parts = typeof pos === 'string' ? pos.split(',').map((x) => x.trim()) : [];
  const m = parts.every((x) => /^\d+(\.\d+)?$/u.test(x)) ? parts.map(Number) : [];
  const ok = m.length === 4 && m.every((x) => Number.isFinite(x) && x >= 0) && m[2] > 0 && m[3] > 0 && m[0] + m[2] <= 100 && m[1] + m[3] <= 100;
  if (!ok) fail('screen', `${path}.pos は ${PRESETS.join('・')} か "x,y,w,h"（画面の中の %、はみ出さない）です（${pos}）`);
  return m;
}

function screenAreas(s) {
  count('screen', 'areas', s.areas, 2, 8);
  const list = s.areas.map((raw, i) => {
    const a = item('screen', `areas[${i}]`, raw);
    oneOf('screen', `areas[${i}].kind`, a.kind, KINDS);
    return a;
  });
  unique('screen', list.map((a) => a.label), '領域の名前');
  unique('screen', list.map((a) => a.pos).filter((p) => PRESETS.includes(p)), 'pos');
  const presets = new Set(list.map((a) => a.pos));
  return list.map((a, i) => ({ ...a, no: i + 1, rect: areaRect(`areas[${i}]`, a.pos, presets) }));
}

function screenCallouts(s, areas) {
  count('screen', 'callouts', s.callouts, 1, 6);
  const list = s.callouts.map((raw, i) => {
    const c = item('screen', `callouts[${i}]`, raw, 'text');
    const n = c.n ?? i + 1;
    if (!isIndex(n, 9)) fail('screen', `callouts[${i}].n は 1〜9 の整数にしてください（${c.n}）`);
    const area = areas.find((a) => a.label === c.area) || fail('screen', `callouts[${i}] の「${c.area}」という領域がありません`);
    return { ...c, n, area };
  });
  unique('screen', list.map((c) => c.n), '番号');
  return list;
}

const screen = {
  title: '画面の略図', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'areas', 'callouts'],
  body(s, v, say, sayOptional) {
    const dev = DEVICES[oneOf('screen', 'device', s.device ?? 'browser', Object.keys(DEVICES))];
    const areas = screenAreas(s);
    const callouts = screenCallouts(s, areas);
    const [cx0, cx1, cy0, cy1] = dev.content;
    const [fx0, fx1, fy0, fy1] = dev.frame;
    const toSlide = ([x, y, w, h]) => [cx0 + (x * (cx1 - cx0)) / 100, cx0 + ((x + w) * (cx1 - cx0)) / 100, cy0 + (y * (cy1 - cy0)) / 100, cy0 + ((y + h) * (cy1 - cy0)) / 100].map(r);
    const out = [
      ...header(s, v, say, 'SCREEN'),
      `その下に、${dev.name}の画面の略図（ワイヤーフレーム）を描く。画面の枠（横幅の ${fx0}〜${fx1}%、上から ${fy0}〜${fy1}%）: 白地に${v.n.text}の細い輪郭線、${dev.chrome}。画面の中は${v.subOnDark}の線と${v.ghost}の面だけで表し、文字は描かない（文字・数字・ロゴも描かない。番号の丸だけは描く）。`,
    ];
    for (const a of areas) {
      const [x0, x1, y0, y1] = toSlide(a.rect);
      out.push(`領域 ${a.no}（横幅の ${x0}〜${x1}%、上から ${y0}〜${y1}%）: ${kindText(v, a.kind)}。`);
    }
    for (const c of callouts) {
      out.push(`番号の丸 ${c.n}: 領域 ${c.area.no} の左上の角に重ねて、${v.sol}の塗りの小さな丸（白い縁取り）、中に${v.n.onSol}の太字の数字${sayOptional(String(c.n))}。`);
    }
    const [px0, px1] = dev.panel;
    const cell = (84 - 26) / callouts.length;
    out.push(`画面の右（横幅の ${px0}〜${px1}%、上から 26〜84%）に、番号付きの説明を上から順に ${callouts.length} 個並べる。`);
    callouts.forEach((c, i) => {
      const y0 = r(26 + i * cell);
      out.push(`説明 ${c.n}（上から ${y0}〜${r(y0 + Math.min(cell - 2, 12))}%）: 左に番号の丸と同じ色の小さな丸と数字（番号の丸 ${c.n} と同じ数字）、右に${v.n.text}の太字${say(c.text)}。`);
    });
    out.push('番号の丸と説明のほかに、画面から説明へ線や矢印を引かない。', GUARD);
    return out;
  },
  review: (s) => [
    ...s.callouts.map((c, i) => `番号の丸 ${c.n ?? i + 1} が「${c.area}」の位置にあるか`),
    '画面の中に文字（ダミーの文字やロゴも）が描かれていないか',
  ],
};

export const VISUAL_PAGE = { overview, journey, screen };
