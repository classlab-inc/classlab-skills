// 追加のレイアウトパターン: 大きな一言・マトリクス・循環図・ピラミッド・ファネル・ベン図・お客様の声・
// よくある質問・体制図・チェックリスト・ロードマップ・ベントーグリッド・活用シーン・2 段組み
import { asLines, fail, header, isIndex, lineCount, requireFields, toItem } from './helpers.mjs';
import { shades } from '../vocabulary.mjs';

const QUADRANTS = { tl: '左上', tr: '右上', bl: '左下', br: '右下' };

export const PATTERNS = {
  statement: {
    title: '大きな一言', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading'],
    body(s, v, say) {
      const out = [];
      if (s.label && v.labels) out.push(`画面の中央より少し上に、${v.p.label}: ${say(s.label)}`);
      const mark = s.mark ? `。「${s.mark}」の部分だけ、文字の下に${v.p.marker}を引く` : '';
      out.push(`画面の中央に、${v.text}のとても大きく太い文字を中央揃えで（${lineCount(s.heading)} 行）: ${say(s.heading)}${mark}`);
      if (s.sub) out.push(`その下に${v.muted}の中くらいの文字（中央揃え）: ${say(s.sub)}`);
      out.push('ほかの要素は置かない。余白を大きく取る。');
      return out;
    },
  },
  matrix: {
    title: '2×2 のマトリクス', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'xAxis', 'yAxis', 'items'],
    body(s, v, say) {
      const head = header(s, v, say, 'POSITIONING');
      const items = s.items.map((it) => {
        if (!QUADRANTS[it.quadrant]) fail('matrix', `items の quadrant は tl・tr・bl・br のどれか（${it.label}）`);
        const look = it.highlight ? `${v.p.solFill}の大きな円の中に${v.n.onSol}の太字` : `${v.n.muted}の小さな円の横に${v.n.text}の文字`;
        return `${QUADRANTS[it.quadrant]}の象限: ${look}${say(it.label)}`;
      });
      const quads = s.quadrants ? Object.entries(s.quadrants).map(([k, x]) => `${QUADRANTS[k]}の象限の隅に${v.n.muted}の小さな文字${say(x)}`) : [];
      return [
        '左 35% に見出しを置く。', ...head,
        `右 60% に 2×2 のマトリクス。${v.n.surface}の面に、${v.n.muted}の細い縦軸と横軸が十字に交わる。軸の先に矢印。`,
        `横軸: 左端に${v.n.muted}の文字${say(s.xAxis.low)}、右端に${v.n.muted}の文字${say(s.xAxis.high)}。縦軸: 下端に${v.n.muted}の文字${say(s.yAxis.low)}、上端に${v.n.muted}の文字${say(s.yAxis.high)}。`,
        `右上の象限だけ、${v.solTint}の面にする。`,
        ...quads, ...items,
      ];
    },
    review: (s) => ['項目が指定した象限にあるか:', ...s.items.map((it) => `${it.label}: ${QUADRANTS[it.quadrant] || it.quadrant}`)],
  },
  cycle: {
    title: '循環図', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'steps'],
    body(s, v, say) {
      const head = header(s, v, say, 'CYCLE');
      const steps = s.steps.map(toItem);
      const center = s.center ? `円の中央に${v.n.text}の太字${say(s.center)}。` : '';
      return [
        '左 35% に見出しを置く。', ...head,
        `右 60% に、${steps.length} つの段階を大きな円周上に等間隔で並べた循環図。いちばん上から時計回りに並べる。各段階は${v.p.card}（${v.p.shadow}）で、${v.p.icon}（${v.n.sol}）と${v.n.text}の太字。段階の間は、円周に沿った${v.n.sol}の太い矢印（時計回り）。${center}`,
        ...steps.map((st, i) => `段階 ${i + 1}（${i === 0 ? 'いちばん上' : `時計回りに ${i + 1} 番目`}）: ${say(st.label)}${st.icon ? `（アイコン=${st.icon}）` : ''}`),
      ];
    },
    review: (s) => [`段階が時計回りに ${s.steps.map((x) => toItem(x).label).join(' → ')} の順か`, '矢印が時計回りか'],
  },
  pyramid: {
    title: 'ピラミッド', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'levels'],
    body(s, v, say) {
      const head = header(s, v, say, 'STRUCTURE');
      const cols = shades(v, s.levels.length).slice().reverse();
      return [
        ...head,
        `その下の左 50% に、${s.levels.length} 段のピラミッド（上が細い台形の積み重ね、段の間に細い白い隙間）。上の段ほど濃い色、下の段ほど淡い色。各段の中に${v.n.text}の太字の名前。各段の右に、${v.p.dashedLine}でつないだ説明（${v.n.muted}の文字）。`,
        ...s.levels.map((lv, i) => `段 ${i + 1}（上から、色 ${cols[i]}）: 名前${say(lv.label)}${lv.desc ? `、説明${say(lv.desc)}` : ''}`),
      ];
    },
    review: (s) => [`段の順番が上から ${s.levels.map((l) => l.label).join(' → ')} か`],
  },
  funnel: {
    title: 'ファネル', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'stages'],
    body(s, v, say) {
      requireFields('funnel', s.stages, 'stages', ['label']);
      const head = header(s, v, say, 'FUNNEL');
      const cols = shades(v, s.stages.length);
      return [
        ...head,
        `その下の中央に、${s.stages.length} 段の漏斗（上が最も幅広く、下へ行くほど細くなる横長の台形の積み重ね）。上の段ほど淡い色、下の段ほど濃い色。各段の中に${v.n.text}の太字の段階名、段の右側に${v.n.text}の太字の数字。`,
        ...s.stages.map((st, i) => `段 ${i + 1}（上から、色 ${cols[i]}）: ${say(st.label)}${st.value ? `、数字${say(st.value)}` : ''}`),
      ];
    },
    review: (s) => [`段の順番が上から ${s.stages.map((x) => x.label).join(' → ')} で、下へ行くほど細いか`],
  },
  venn: {
    title: 'ベン図', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'circles'],
    body(s, v, say) {
      if (s.circles.length < 2 || s.circles.length > 3) fail('venn', 'circles は 2〜3 個');
      const head = header(s, v, say, 'CONCEPT');
      const tones = [v.before, v.muted, v.sol];
      return [
        '左 35% に見出しを置く。', ...head,
        `右 60% に、${s.circles.length} つの大きな円が重なるベン図。円は半透明の淡い色（重なりがはっきり分かる）。各円の重ならない部分に${v.n.text}の太字の名前。`,
        ...s.circles.map((ci, i) => `円 ${i + 1}（${tones[i]}）: ${say(ci)}`),
        s.center ? `すべての円が重なる中央に、${v.p.solFill}の小さな円と、その中に${v.n.onSol}の太字${say(s.center)}` : '',
      ].filter(Boolean);
    },
  },
  quote: {
    title: 'お客様の声', tone: 'light', zone: 'footer', overlay: 'footer', required: ['quote'],
    body(s, v, say) {
      const out = [];
      if (v.labels && s.label !== '') out.push(`左上に、${v.p.label}: ${say(s.label || 'VOICE')}`);
      out.push(`画面の中央に、${v.p.quoteMark}を 1 つ。その下に、${v.text}の大きく太い文字の引用（中央揃え、${lineCount(s.quote)} 行）: ${say(s.quote)}`);
      if (s.person) out.push(`その下に、短い${v.n.hi}の横線と、${v.muted}の文字（中央揃え）: ${say(s.person)}`);
      out.push('人物の写真や顔は描かない。');
      return out;
    },
  },
  faq: {
    title: 'よくある質問', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'items'],
    body(s, v, say) {
      requireFields('faq', s.items, 'items', ['q', 'a']);
      const head = header(s, v, say, 'FAQ');
      return [
        ...head,
        `その下に、質問と答えの組を ${s.items.length} つ、縦に並べる（${v.p.card}、${v.p.shadow}）。各カードは、左に${v.n.sol}の丸に${v.n.onSol}の「Q」、その右に${v.n.text}の太字の質問。その下に、左に${v.before}の丸に${v.n.onSol}の「A」、その右に${v.n.muted}の答え。`,
        ...s.items.map((it, i) => `組 ${i + 1}: 質問${say(it.q)}、答え${say(it.a)}`),
      ];
    },
  },
  team: {
    title: '体制図', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'top', 'members'],
    body(s, v, say) {
      requireFields('team', s.members, 'members', ['title']);
      const head = header(s, v, say, 'TEAM');
      const top = typeof s.top === 'string' ? { title: s.top } : s.top;
      return [
        ...head,
        `その下に体制図。上の中央に、${v.p.solFill}の角丸カードの中に${v.n.onSol}の太字${say(top.title)}${top.desc ? `、その下に${v.n.onSol}の小さな文字${say(top.desc)}` : ''}。`,
        `そこから${v.n.muted}の細い線が下へ分かれ、横に並んだ ${s.members.length} 枚の${v.p.card}（${v.p.shadow}）につながる。各カードの上に${v.n.sol}の${v.p.icon}、${v.n.text}の太字の役割名、${v.n.muted}の説明。`,
        ...s.members.map((m, i) => `カード ${i + 1}: 役割名${say(m.title)}${m.desc ? `、説明${say(m.desc)}` : ''}${m.icon ? `（アイコン=${m.icon}）` : ''}`),
      ];
    },
    review: (s) => [`上のカードから ${s.members.length} 枚のカードすべてに線がつながっているか`],
  },
  checklist: {
    title: 'チェックリスト', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'items'],
    body(s, v, say) {
      const head = header(s, v, say, 'CHECK');
      const cols = s.items.length > 3 ? '2 列' : '1 列';
      return [
        ...head,
        `その下に、${s.items.length} 項目のチェックリストを ${cols}で並べる。各項目は${v.p.card}（${v.p.shadow}）で、左に${v.p.checkMark}、右に${v.n.text}の太字。`,
        ...asLines(s.items).map((it, i) => `項目 ${i + 1}: ${say(it)}`),
      ];
    },
  },
  roadmap: {
    title: 'ロードマップ', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'phases'],
    body(s, v, say) {
      requireFields('roadmap', s.phases, 'phases', ['label']);
      if (s.current != null && !isIndex(s.current, s.phases.length)) fail('roadmap', `current は 1〜${s.phases.length} の整数`);
      const head = header(s, v, say, 'ROADMAP');
      const cols = shades(v, s.phases.length);
      const out = [
        ...head,
        `その下に、左下から右上へ階段状に上がっていく ${s.phases.length} つの大きな円（段階）。円と円は細い${v.n.text}の矢印でつなぐ。左の円ほど淡い色、右の円ほど濃い色。円の中に${v.n.onSol}の太字の段階名。各円の下に、${v.p.card}を小さく縦に並べ、${v.n.text}の文字で中身を書く。`,
        ...s.phases.map((p, i) => `段階 ${i + 1}（色 ${cols[i]}）: 円の中${say(p.label)}${p.items ? `、下のカード${say(p.items)}` : ''}`),
      ];
      if (s.current) out.push(`段階 ${s.current} の円の横に、${v.n.sol2}の細い枠の角丸のタグ${say('現在地')}を付け、そこから下へ${v.n.sol2}の細い点線を引く。`);
      return out;
    },
    review: (s) => [`段階が左下から右上へ ${s.phases.map((p) => p.label).join(' → ')} の順か`],
  },
  bento: {
    title: 'ベントーグリッド', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'tiles'],
    body(s, v, say) {
      if (s.tiles.length < 3 || s.tiles.length > 5) fail('bento', 'tiles は 3〜5 個');
      requireFields('bento', s.tiles, 'tiles', ['title']);
      const head = header(s, v, say, 'FEATURES');
      return [
        ...head,
        `その下に、大きさの違う角丸のタイルを組み合わせたベントーグリッド（隙間は均一）。タイル 1 は左側の縦長の大きなタイルで、${v.p.solFill}の面に${v.n.onSol}の文字。ほかのタイルは右側に 2 列で並ぶ${v.p.card}（${v.p.shadow}）で、${v.n.sol}の${v.p.icon}と${v.n.text}の文字。`,
        ...s.tiles.map((t, i) => `タイル ${i + 1}: 題${say(t.title)}${t.desc ? `、説明${say(t.desc)}` : ''}${t.icon ? `（アイコン=${t.icon}）` : ''}`),
      ];
    },
  },
  gallery: {
    title: '活用シーン', people: true, tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'items'],
    body(s, v, say) {
      if (s.items.length < 2 || s.items.length > 4) fail('gallery', 'items は 2〜4 個');
      requireFields('gallery', s.items, 'items', ['title']);
      const head = header(s, v, say, 'USE CASES');
      return [
        ...head,
        `その下に、${v.p.card}を ${s.items.length} 枚横に並べる（${v.p.shadow}）。各カードの上半分は${v.p.pictureInCard}、下半分に${v.n.text}の太字の題と${v.n.muted}の説明。絵の中の書類や画面の文字は読めないようにぼかす。`,
        ...s.items.map((it, i) => `カード ${i + 1}: 絵=${it.visual || v.p.future}、題${say(it.title)}${it.desc ? `、説明${say(it.desc)}` : ''}`),
      ];
    },
  },
  twocol: {
    title: '2 段組み', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'body'],
    body(s, v, say) {
      const head = header(s, v, say, 'ABOUT');
      const out = ['左 40% に見出しを置く（縦の中央より上）。', ...head,
        `右 50% に、${v.n.text}の中くらいの文字の本文（行間ゆったり、段落の間を空ける）: ${say(s.body)}`];
      if (s.facts) {
        requireFields('twocol', s.facts, 'facts', ['label', 'value']);
        out.push(`本文の下に、細い${v.n.muted}の横線で区切った 2 列の小さな表（左が${v.n.muted}の項目名、右が${v.n.text}の太字の値）: ${s.facts.map((f) => `${say(f.label)}=${say(f.value)}`).join('、')}`);
      }
      return out;
    },
  },
};
