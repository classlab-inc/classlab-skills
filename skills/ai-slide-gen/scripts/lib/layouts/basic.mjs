// 基本の型: 表紙・目次・章扉・課題・解決の宣言・特長・締め・自由形式
// 表紙と締めはテーマごとに構図が違うので、themes/<id>/layouts.mjs で上書きできる（ここはどのテーマでも使える簡素な形）。
import { asLines, cardLines, fail, header, lineCount } from './helpers.mjs';

export const BASIC = {
  cover: {
    title: '表紙', tone: 'light', bg: 'plain', zone: 'cover', overlay: 'cover', required: ['heading'],
    body(s, v, say) {
      const out = ['文字はすべて左揃えで、左端から 6% の位置にそろえる。'];
      if (s.tag !== '') out.push(`上から 30% のあたりに、${v.hi}の太字の小さなラベル: ${say(s.tag || 'SALES DECK')}`);
      out.push(`その下に、${v.text}の、とても大きく太い題名（${lineCount(s.heading)} 行）: ${say(s.heading)}`);
      out.push(`題名の下に、${v.n.hi}の短い太い横線。`);
      if (s.lead) out.push(`その下に、${v.muted}の中くらいの文字: ${say(s.lead)}`);
      if (s.meta) out.push(`左下（下から 8%）に、${v.muted}の小さな文字（1 行ずつ）: ${say(s.meta)}`);
      return out;
    },
  },
  agenda: {
    title: '目次', tone: 'light', zone: 'footer', overlay: 'footer', required: ['items'],
    body(s, v, say) {
      const items = s.items.map((it, i) => {
        const o = typeof it === 'string' ? { title: it } : it;
        const en = o.en ? `、英字${say(o.en)}` : '';
        return `項目 ${i + 1}: 番号${say(String(i + 1))}、項目名${say(o.title)}${en}`;
      });
      const out = [`左 40% に、${v.text}のとても大きな太字: ${say(s.heading || '目次')}`];
      if (s.lead) out.push(`その下に${v.muted}の中くらいの文字: ${say(s.lead)}`);
      out.push(`右 50% に、番号付きの項目を縦に等間隔で並べる。各項目は、${v.hi}の大きめの数字、その右に${v.n.text}の太字の項目名、項目名の下に${v.n.muted}の小さな英字の大文字（字間を広く）。`);
      return [...out, ...items];
    },
  },
  section: {
    title: '章扉', tone: 'light', zone: 'footer', overlay: 'footer', required: ['number', 'heading'],
    body(s, v, say, sayOptional) {
      const out = [];
      if (s.en) out.push(`画面の上半分（上から 12%〜45%）に、幅いっぱいのとても大きく、${v.ghost}の英字の大文字（背景の飾り。左寄せ）: ${sayOptional(s.en)}`);
      out.push(s.en ? '下半分（上から 50% より下）に、左寄せで文字を置く。数字と見出しは大きな英字と重ねない。' : '左寄せで縦の中央あたりに文字を置く。');
      out.push(`${v.p.hiRange}の大きな数字: ${say(s.number)}`);
      out.push(`その下に${v.text}の太字の見出し（大きく ${lineCount(s.heading)} 行）: ${say(s.heading)}`);
      if (s.sub) out.push(`その下に${v.muted}の中くらいの文字: ${say(s.sub)}`);
      return out;
    },
  },
  problem: {
    title: '課題', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'issues'],
    body(s, v, say) {
      return [
        ...header(s, v, say, 'PROBLEM'),
        `その下に${v.p.card} ${s.issues.length} 枚を横に並べる（${v.p.shadow}）。各カードの上部に${v.before}の${v.p.icon}、その下に${v.n.text}の太字の小見出し、その下に${v.n.muted}の説明文。課題なので色は${v.n.before}だけを使い、${v.n.sol}は使わない。`,
        ...cardLines(s.issues, say, v.n.before, v),
      ];
    },
  },
  message: {
    title: '解決の宣言', people: true, tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading'],
    body(s, v, say) {
      const left = s.side === 'left';
      if (s.side && !['left', 'right'].includes(s.side)) fail('message', `side は left か right（${s.side}）`);
      const out = [
        left ? '右 45% に文字を置く。' : '左 45% に文字を置く。',
        ...header(s, v, say, 'SOLUTION', { area: left ? '右半分の上' : '左上' }),
      ];
      if (s.body) out.push(`その下に${v.n.text}の中くらいの文字の本文 ${lineCount(s.body)} 行（行間ゆったり）: ${say(s.body)}`);
      out.push(`${left ? '左' : '右'} 50% に、${v.p.picture}: ${s.visual || v.p.future}。${v.p.pictureBackdrop}`);
      return out;
    },
  },
  cards: {
    title: '特長', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'cards'],
    body(s, v, say) {
      const arrange = {
        row: `その下に${v.p.card} ${s.cards.length} 枚を横に並べる（${v.p.shadow}）。各カードの上部に、${v.sol}〜${v.sol2}の${v.p.icon}、その下に${v.n.text}の太字の小見出し、その下に${v.n.muted}の説明文。`,
        grid: `その下に${v.p.card}を 2 列×2 段の格子に並べる（${v.p.shadow}）。各カードは、左に${v.sol}の丸い背景の${v.p.icon}、右に${v.n.text}の太字の小見出しと${v.n.muted}の説明文。`,
        list: `左 40% に見出しを置き、右 55% に${v.p.card}を縦に並べる（${v.p.shadow}）。各カードは、左に${v.sol}の${v.p.icon}、右に${v.n.text}の太字の小見出しと、その下に${v.n.muted}の説明文。`,
      };
      const vt = s.variant || 'row';
      if (!arrange[vt]) fail('cards', `variant は row・grid・list のどれか（${vt}）`);
      if (vt === 'grid' && s.cards.length !== 4) fail('cards', 'variant grid はカード 4 枚');
      return [...header(s, v, say, 'FEATURES'), `${arrange[vt]}写真は使わない。`, ...cardLines(s.cards, say, v.n.sol, v)];
    },
  },
  closing: {
    title: '締め', tone: 'light', bg: 'plain', zone: 'closing', overlay: 'closing', required: ['heading'],
    body(s, v, say) {
      const out = [
        '文字は上から 26%〜66% の間に、中央揃えで置く。',
        `見出し（${v.text}、大きく太く ${lineCount(s.heading)} 行）: ${say(s.heading)}`,
      ];
      if (s.sub) out.push(`その下（${v.muted}、中くらい）: ${say(s.sub)}`);
      out.push(`その下に短く細い${v.hi}の横線。`);
      if (s.contact) out.push(`その下（${v.muted}、小さく、1 行ずつ）: ${say(s.contact)}`);
      return out;
    },
  },
  custom: {
    title: '自由形式', tone: 'light', zone: 'footer', overlay: 'footer', required: ['prompt', 'expect'],
    body(s, v, say, sayOptional) {
      // 2026-12: 見出しを書かないと描かれなかった。heading があれば、ほかの型と同じ見出しを付け、図は下に置く
      const head = s.heading ? [...header(s, v, say, s.label ?? ''), '見出しは上から 20% までに収める。図や本文は上から 22% より下に置く。'] : [];
      // 見出し・リード・添え字と同じ文字は、1 行ずつでもつなげた形でも expect から外す（二重に照合しない）
      const shown = [s.heading, s.lead, s.tag].flatMap((x) => [...asLines(x), asLines(x).join('')]).filter(Boolean);
      asLines(s.expect).filter((l) => !(s.heading && shown.includes(l))).forEach((l) => say(l));
      asLines(s.optional).forEach((l) => sayOptional(l));
      return [...head, s.prompt];
    },
  },
};
