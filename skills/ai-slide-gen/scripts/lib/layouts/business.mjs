// 事業の型: 導入事例・料金
import { header } from './helpers.mjs';

export const BUSINESS = {
  case: {
    title: '導入事例', people: true, tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading'],
    body(s, v, say) {
      const out = ['左 50% に文字を置く。', ...header(s, v, say, 'CASE STUDY')];
      if (s.company) out.push(`見出しの下に${v.muted}の小さな文字: ${say(s.company)}`);
      if (s.quote) out.push(`その下に${v.n.text}の中くらいの文字の引用（先頭に${v.p.quoteMark}）: ${say(s.quote)}`);
      if (s.results) out.push(`その下に、成果を小さな${v.p.card}で横に並べる（${v.p.shadow}）。各カードの文字は${v.n.text}の太字で、数字だけ${v.p.kpiColor}: ${say(s.results)}`);
      out.push(`右 45% に、${v.p.picture}: ${s.visual || `${v.p.future}。担当者が穏やかに打ち合わせをしている`}。`);
      return out;
    },
    review: () => ['会社名・数値に掲載の許可と出典があるか'],
  },
  pricing: {
    title: '料金', tone: 'light', zone: 'footer', overlay: 'footer', required: ['heading', 'plans'],
    body(s, v, say) {
      const head = header(s, v, say, 'PRICING');
      const plans = s.plans.map((p, i) => {
        const unit = p.unit ? `、単位${say(p.unit)}` : '';
        const feats = p.features ? `、機能${say(p.features)}` : '';
        const hl = p.highlight ? `（このカードだけ上辺に${v.p.solFill}の太い帯を付け、価格の下に${v.p.marker}を引く）` : '';
        return `プラン ${i + 1}${hl}: プラン名${say(p.name)}、価格${say(p.price)}${unit}${feats}`;
      });
      const out = [
        ...head,
        `その下に${v.p.card} ${s.plans.length} 枚を横に並べる（${v.p.shadow}）。各カードの上から: ${v.n.text}の太字のプラン名、とても大きな${v.n.text}の価格と小さな単位、細い淡い線、機能の箇条書き（先頭に${v.n.sol}の小さなチェック印、${v.n.text}の文字）。価格と単位は指定どおりに書く。`,
        ...plans,
      ];
      if (s.note) out.push(`カードの下に${v.n.muted}の小さな注記: ${say(s.note)}`);
      return out;
    },
    review: () => ['価格と単位が一字一句指定どおりか'],
  },
};
