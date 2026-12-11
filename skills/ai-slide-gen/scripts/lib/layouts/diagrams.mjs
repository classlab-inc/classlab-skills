// 図の型: 構成図・流れ図・棒グラフ・数字のカード・比較表・左右の比較・段階・日程表
import { asLines, fail, header, isIndex, isSymbol, ratios, requireFields, sayNumber, toItem } from './helpers.mjs';
import { stepColor } from '../vocabulary.mjs';

// 表の記号（セルに 1 つでも含めば記号の表として描く）
const TABLE_SYMBOLS = /[○◯△✕×◎▲●✓✔]/u;

function boxList(items, say) {
  return items.map((it) => `${say(it.label)}${it.icon ? `（アイコン=${it.icon}）` : ''}`).join('、');
}

export const DIAGRAMS = {
  hub: {
    title: '構成図', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'inputs', 'center', 'outputs'],
    body(s, v, say, sayOptional, ctx) {
      const inputs = s.inputs.map(toItem);
      const outputs = s.outputs.map(toItem);
      const center = typeof s.center === 'string' ? { title: s.center } : s.center;
      const head = header(s, v, say, 'SYSTEM');
      const left = `左の列（これまでの入口なので${v.n.before}）: 列の上に${v.n.muted}の小さな文字${say(s.inputsLabel || 'これまでの入口')}。縦に ${inputs.length} 枚の${v.p.card}（${v.p.shadow}）。各カードの左に${v.before}の${v.p.icon}、右に${v.n.text}の太字。上から ${boxList(inputs, say)}`;
      const title = say(center.title);
      const sub = center.sub ? `、その下に${v.n.onSol}の小さな文字${say(center.sub)}` : '';
      return [
        ...head,
        'その下に、左から右へ流れる構成図を描く。',
        left,
        `中央: ${v.p.solFill}の大きな円。中に${v.n.onSol}の太字${title}${sub}。${v.p.glow}`,
        `右の列（${ctx.product} でつながる先なので${v.n.sol}）: 列の上に${v.n.muted}の小さな文字${say(s.outputsLabel || '自動でつながる先')}。縦に ${outputs.length} 枚の${v.p.card}（${v.p.shadow}）。各カードの左に${v.sol}の${v.p.icon}、右に${v.n.text}の太字。上から ${boxList(outputs, say)}`,
        `左の ${inputs.length} 枚から中央の円へ、中央の円から右の ${outputs.length} 枚へ、${v.p.arrow}でつなぐ（矢印は必ず左から右向き）。`,
      ];
    },
    review: (s, v) => [`矢印が左の ${s.inputs.length} 枚 → 中央 → 右の ${s.outputs.length} 枚へ、左から右向きにつながっているか`, `左の列のアイコンが${v.n.before}、中央と右の列が${v.n.sol}か`],
  },
  flow: {
    title: '業務の流れ図', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'steps'],
    body(s, v, say, sayOptional, ctx) {
      const steps = s.steps.map(toItem);
      const h = s.highlight;
      if (h && !(isIndex(h.from, steps.length) && isIndex(h.to, steps.length) && h.from <= h.to)) fail('flow', `highlight の範囲が不正です（from・to は 1〜${steps.length} の整数）`);
      const out = [
        ...header(s, v, say, 'WORKFLOW'),
        `その下に、左から右へ ${steps.length} 個の工程を横一列に並べた流れ図。各工程は${v.p.card}（${v.p.shadow}）で、上に${v.p.icon}、下に${v.n.text}の太字の工程名。工程の間は${v.p.arrow}（右向き）。`,
        ...steps.map((st, i) => `工程 ${i + 1}: ${say(st.label)}${st.icon ? `（アイコン=${st.icon}）` : ''}`),
      ];
      if (h) {
        out.push(`工程 ${h.from}〜${h.to} の ${h.to - h.from + 1} 個だけ、カードの枠とアイコンを${v.sol}にする（${ctx.product} が担う範囲）。ほかの工程のアイコンは${v.before}。`);
        if (h.label) out.push(`工程 ${h.from}〜${h.to} の上にまたがる${v.n.sol}の横長の角かっこと、その上に${v.n.sol}〜${v.n.sol2}の太字: ${say(h.label)}`);
      }
      if (s.caption) out.push(`流れ図の下に${v.muted}の中くらいの文字: ${say(s.caption)}`);
      return out;
    },
    review: (s, v) => ['工程の順番と矢印の向き（左から右）', ...(s.highlight ? [`${v.n.sol}の範囲が工程 ${s.highlight.from}〜${s.highlight.to} か`] : [])],
  },
  chart: {
    title: '棒グラフ', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'bars'],
    body(s, v, say, sayOptional) {
      requireFields('chart', s.bars, 'bars', ['label', 'value']);
      if (s.kpi) requireFields('chart', [s.kpi], 'kpi', ['title', 'value']);
      const values = s.bars.map((b) => Number(b.value));
      if (values.some((x) => !Number.isFinite(x) || x <= 0)) fail('chart', 'bars[].value は正の数で指定してください');
      const pct = ratios(values);
      const head = header(s, v, say, 'DATA');
      const cardTitle = say(s.title || '比較');
      const bars = s.bars.map((b, i) => {
        const color = b.highlight ? v.sol : v.before;
        return `棒 ${i + 1}: 色は${color}、高さは最も高い棒を 100 としたとき ちょうど ${pct[i]}、棒の上に${v.n.text}の太字${say(b.display || String(b.value))}、棒の下に${v.n.muted}の文字${say(b.label)}`;
      });
      const out = [
        ...head,
        `その下に${v.p.card}（ダッシュボード風、${v.p.shadow}）を並べる。`,
        `左のカード（横幅 55%）: 左上に${v.n.text}の太字${cardTitle}。中に縦向きの棒グラフ ${s.bars.length} 本（軸・目盛り・格子は描かない。下に細い基準線だけ）。棒は左から:`,
        ...bars,
      ];
      if (s.kpi) {
        const kTitle = say(s.kpi.title);
        const kValue = sayNumber(s.kpi.value, say, sayOptional);
        const kNote = s.kpi.note ? `、その下に${v.n.muted}の小さな文字${say(s.kpi.note)}` : '';
        out.push(`右のカード: 左上に${v.n.text}の太字${kTitle}。中央にとても大きな${v.p.kpiNumber}数字${kValue}${kNote}。`);
      }
      if (s.note) out.push(`カードの下、左寄せに${v.n.muted}の小さな注記: ${say(s.note)}`);
      return out;
    },
    review: (s) => {
      const pct = ratios(s.bars.map((b) => Number(b.value)));
      return [`棒の高さの比: ${s.bars.map((b, i) => `${b.label} ${pct[i]}`).join(' / ')}`];
    },
  },
  numbers: {
    title: '数字のカード', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'kpis'],
    body(s, v, say, sayOptional) {
      requireFields('numbers', s.kpis, 'kpis', ['title', 'value']);
      const tone = { accent: v.p.kpiColor, before: v.before };
      const head = header(s, v, say, 'DATA');
      const cards = s.kpis.map((k, i) => {
        const title = say(k.title);
        const value = sayNumber(k.value, say, sayOptional);
        return `カード ${i + 1}: 項目名${title}、数字${value}（色は${tone[k.tone] || v.text}）${k.note ? `、補足${say(k.note)}` : ''}`;
      });
      if (s.variant && !['cards', 'hero'].includes(s.variant)) fail('numbers', `variant は cards か hero（${s.variant}）`);
      const arrange = s.variant === 'hero'
        ? `その下の左 55% に、カード 1 の数字だけを画面でいちばん大きく（高さは画面の 35% ほど）、${v.p.hiRange}の文字で描き、項目名と補足を添える。右 40% に、残りのカードを${v.p.card}（${v.p.shadow}）で縦に並べる。`
        : `その下に${v.p.card}を ${s.kpis.length} 枚、横に等間隔で並べる（ダッシュボード風、${v.p.shadow}）。各カードの左上に${v.n.text}の太字の項目名、中央にとても大きな数字（数字のあとの単位は数字の 1/3 の大きさ）、その下に${v.n.muted}の小さな補足。`;
      const out = [...head, arrange, ...cards];
      if (s.note) out.push(`カードの下、左寄せに${v.n.muted}の小さな注記: ${say(s.note)}`);
      return out;
    },
  },
  table: {
    title: '比較表', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'columns', 'rows'],
    body(s, v, say) {
      s.rows.forEach((r) => {
        if (!Array.isArray(r.cells) || r.cells.length !== s.columns.length) fail('table', `行「${r.label}」のセルの数が列の数（${s.columns.length}）と合いません`);
        if (r.cells.some((x) => x == null || String(x).trim() === '')) fail('table', `行「${r.label}」に空のセルがあります`);
      });
      const hi = s.highlight ?? null;
      const hiName = hi == null ? null : typeof hi === 'number' ? s.columns[hi] : hi;
      if (hi != null && !s.columns.includes(hiName)) fail('table', `highlight の列「${hi}」がありません`);
      const head = header(s, v, say, 'COMPARISON');
      const colHead = s.columns.map((x) => say(x)).join('');
      const cell = (x) => (isSymbol(String(x)) ? `「${x}」` : say(String(x)));
      const rows = s.rows.map((r) => `${say(r.label)}の行: ${s.columns.map((col, j) => `${col}=${cell(r.cells[j])}`).join('、')}`);
      // 2026-12: 文字だけの表にも ○△✕ を描き足していた（table の作り直し率 64%）。記号の指示はセルに記号があるときだけ
      // 記号を含むセル（「◎ 対応」も）があれば記号の表。1 字でも「-」「—」は記号に数えない
      const hasSymbol = s.rows.some((r) => r.cells.some((x) => TABLE_SYMBOLS.test(String(x))));
      const out = [
        ...head,
        `その下に、${s.rows.length} 行 × ${s.columns.length} 列の${hasSymbol ? '比較表' : '表'}。罫線は${v.n.muted}の細い横線だけ。縦線は描かない。`,
        `列の見出し（表の上、${v.n.text}の太字）: 左から ${colHead}`,
        `左端の列は項目名（${v.n.text}の中くらいの太字）。各セル${hasSymbol ? '（記号は大きめ）' : `（${v.n.text}の文字だけ）`}:`,
        ...rows,
        hasSymbol
          ? `○ は${v.n.text}、△ は${v.n.muted}、✕ は薄い${v.n.muted}で描く。記号は指定したセルだけに描く。`
          : 'セルには指定した文字だけを書く。○・△・✕ やチェック印などの記号、アイコン、イラストは描かない。',
      ];
      if (hiName) out.push(`「${hiName}」の列だけ、背景を${v.solTint}の角丸の帯にし、上に${v.n.sol}の細い線を付け${hasSymbol ? `、その列の ○ だけ${v.sol}にする` : ''}。`);
      return out;
    },
    review: (s) => ['表のセルが指定どおりか（指定に無い記号が描かれていないか）:', ...s.rows.map((r) => `${r.label}: ${s.columns.map((col, j) => `${col}=${r.cells[j]}`).join(' / ')}`)],
  },
  compare: {
    title: '導入前と導入後の比較', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'before', 'after'],
    body(s, v, say, sayOptional, ctx) {
      const afterLabel = s.after.label || `${ctx.product} 導入後`;
      // 2026-11-28「何が変わるか（実物: 前・案の絵・後）」: 前・案・後の 3 列
      if (s.variant === 'three') {
        if (asLines(s.middle?.items).length === 0) fail('compare', 'variant three には middle（{ label, items }。items は 1 行以上）が要ります');
        return [
          ...header(s, v, say, 'BEFORE / PLAN / AFTER'),
          `その下に${v.p.card}を左から右へ 3 枚、同じ幅で並べる（${v.p.shadow}）。カードの間に${v.sol}の太い矢印（左から右）。`,
          `左のカード（前）: 上部に${v.p.beforeTag}${say(s.before.label || 'いま')}。その下に${v.n.text}の箇条書き（先頭に${v.n.before}の小さな四角）: ${say(s.before.items)}`,
          `中のカード（案）: 上部に${v.hi}の枠のピル形のラベル${say(s.middle.label || '案')}。その下に${v.n.text}の箇条書き（先頭に${v.hi}の小さな四角）: ${say(s.middle.items)}`,
          `右のカード（後）: 上部に${v.p.afterTag}${say(s.after.label || '変えた後')}。その下に${v.n.text}の箇条書き（先頭に${v.n.sol}の小さな四角）: ${say(s.after.items)}`,
        ];
      }
      if (s.variant && s.variant !== 'two') fail('compare', `variant は two か three（${s.variant}）`);
      return [
        ...header(s, v, say, 'BEFORE & AFTER'),
        `その下に${v.p.card}を左右に 2 枚（${v.p.shadow}）。間に${v.sol}の太い矢印（左から右）。`,
        `左のカード（これまで）: 上部に${v.p.beforeTag}${say(s.before.label || 'これまで')}。その下に${v.n.text}の箇条書き（先頭に${v.n.before}の小さな四角）: ${say(s.before.items)}`,
        `右のカード（${ctx.product} 導入後）: 上部に${v.p.afterTag}${say(afterLabel)}。その下に${v.n.text}の箇条書き（先頭に${v.n.sol}の小さな四角）: ${say(s.after.items)}`,
      ];
    },
    review: (s, v) => s.variant === 'three'
      ? [`左から 前（${v.n.before}）・案（${v.n.hi}）・後（${v.n.sol}）の 3 列の順になっているか`]
      : [`左が${v.n.before}（これまで）、右が${v.n.sol}（導入後）か`],
  },
  steps: {
    title: '導入の流れ', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'steps'],
    body(s, v, say) {
      const n = s.steps.length;
      const head = header(s, v, say, 'PROCESS');
      const steps = s.steps.map((raw, i) => {
        const st = typeof raw === 'string' ? { title: raw } : { ...raw, title: raw.title ?? raw.label };
        const tag = i === n - 1 && s.lastLabel ? s.lastLabel : `STEP ${i + 1}`;
        const desc = st.desc ? `、説明${say(st.desc)}` : '';
        return `段階 ${i + 1}: ラベル${say(tag)}（色 ${stepColor(v, i, n)}）、段階名${say(st.title)}${desc}`;
      });
      const tail = `最後の段階のラベルだけ、色で塗りつぶして${v.n.onSol}の文字にする。`;
      if (s.variant === 'horizontal') {
        return [
          ...head,
          `その下に、左から右へ ${n} 段階を横一列に等間隔で並べる。各段階は、上に角丸のラベル（枠線と文字の色が段階ごとに濃くなる）、その下に${v.n.text}の太字の段階名、その下に${v.n.muted}の説明。ラベルの間は${v.p.arrow}（右向き）でつなぐ。${tail}`,
          ...steps,
        ];
      }
      if (s.variant && s.variant !== 'vertical') fail('steps', `variant は vertical か horizontal（${s.variant}）`);
      return [
        '左 40% に見出しを置く。',
        ...head,
        `右 55% に、上から下へ ${n} 段階を縦に並べる。各段階は、左に角丸のラベル（枠線と文字の色が段階ごとに濃くなる）、右に${v.n.text}の太字の段階名と、その下に${v.n.muted}の説明。ラベルの間は${v.p.arrow}（下向き）でつなぐ。${tail}`,
        ...steps,
      ];
    },
    review: () => ['段階の順番と、ラベルの色が下へ行くほど濃くなっているか'],
  },
  timeline: {
    title: '日程表', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading'],
    body(s, v, say) {
      // 2026-11-30「横タイムラインで何を解いた、どんな問題、社会への影響」: 出来事ごとに 3 段の年表
      if (s.variant === 'chronicle') {
        const ev = s.events;
        if (!Array.isArray(ev) || ev.length < 2 || ev.length > 6) fail('timeline', 'variant chronicle の events は 2〜6 個にしてください');
        ev.forEach((e, i) => ['date', 'title'].forEach((k) => { if (!e?.[k]) fail('timeline', `events[${i}] に ${k} がありません`); }));
        const rowsOf = [['title', s.rowLabels?.[0] || '何を'], ['problem', s.rowLabels?.[1] || 'どんな問題'], ['impact', s.rowLabels?.[2] || '影響']].filter(([k]) => ev.some((e) => e[k]));
        return [
          ...header(s, v, say, 'TIMELINE'),
          `その下に、左から右へ時間が進む横の年表。上に${v.n.text}の太い横線と、出来事ごとの丸の印（${ev.length} 個、等間隔）。丸の上に日付（${v.n.sol}の太字）。`,
          `線の下に、出来事ごとの縦の列。左端に行の名前（${v.n.muted}の太字）: ${rowsOf.map(([, l]) => say(l)).join('')}。行の境は${v.n.muted}の細い横線。`,
          ...ev.map((e, i) => `出来事 ${i + 1}（左から ${i + 1} 番目）: 日付${say(e.date)}、${rowsOf.map(([k, l]) => `${l}=${e[k] ? say(e[k]) : '空ける'}`).join('、')}`),
        ];
      }
      if (s.variant && s.variant !== 'schedule') fail('timeline', `variant は schedule か chronicle（${s.variant}）`);
      if (!s.periods?.length || !s.tasks?.length) fail('timeline', '日程表には periods と tasks が要ります');
      const P = s.periods.length;
      const head = header(s, v, say, 'SCHEDULE');
      const periodHead = s.periods.map((p) => say(p)).join('');
      const tasks = s.tasks.map((t, i) => {
        if (!(isIndex(t.start, P) && isIndex(t.end, P) && t.start <= t.end)) fail('timeline', `作業「${t.title}」の期間が不正です（start・end は 1〜${P} の整数）`);
        return `作業 ${i + 1}: 名前${say(t.title)}、横棒は「${s.periods[t.start - 1]}」の始めから「${s.periods[t.end - 1]}」の終わりまで（${t.end - t.start + 1} 期間分）、色 ${stepColor(v, i, s.tasks.length)}`;
      });
      return [
        ...head,
        `その下に日程表。上に、横に等間隔で期間の見出し（${v.n.muted}の太字）: ${periodHead}。期間の境目に${v.p.dashedLine}の縦線。`,
        `その下に、行ごとに作業名（左端、${v.n.text}の太字）と、角丸の横棒（行ごとに濃くなる色）。`,
        ...tasks,
      ];
    },
    review: (s) => s.variant === 'chronicle' ? ['出来事の順番と、列ごとの 3 段の中身が指定どおりか'] : ['横棒の開始と終了の期間が指定どおりか:', ...s.tasks.map((t) => `${t.title}: ${s.periods[t.start - 1]}〜${s.periods[t.end - 1]}`)],
  },
};
