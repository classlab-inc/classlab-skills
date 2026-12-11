// sunrise テーマの表紙と締め: 明るい無地に、アンバーからオレンジの「朝日」の半円（v3.1 で依頼者が選んだ案 B）
import { fail, lineCount } from '../../scripts/lib/layouts/helpers.mjs';

export const LAYOUTS = {
  cover: {
    title: '表紙', tone: 'light', bg: 'plain', zone: 'cover', overlay: 'cover', required: ['heading'],
    body(s, v, say) {
      const out = [
        `右下から、画面の高さほどの大きな半円が、昇る朝日のようにせり上がる。半円は${v.sol}から${v.sol2}へのなめらかなグラデーションで、輪郭はくっきり。半円の外側に、同心円の細い線（淡い${v.n.sol}）が 3 本。半円の左上の縁に沿って、小さな正方形の粒がいくつか散って舞い上がる。${s.visual || ''}`,
        '文字はすべて左揃えで、左端から 6% の位置にそろえる。文字は半円にかけない。',
      ];
      const tag = s.tag === '' ? null : s.tag || 'SALES DECK';
      if (tag) out.push(`上から 30% のあたりに、${v.hi}の太い英字の大文字（字間を広く）の小さなラベル: ${say(tag)}`);
      out.push(`その下に、${v.text}の、とても大きく太い日本語の題名（${lineCount(s.heading)} 行、画面の幅の 45% ほどを占める大きさ）: ${say(s.heading)}`);
      out.push(`題名の下に、題名の左端から右へ伸びる、細い${v.n.hi}の横線（長さは画面の幅の 30%）。`);
      if (s.lead) {
        if (s.emphasis && !String(s.lead).includes(s.emphasis)) fail('cover', `emphasis「${s.emphasis}」が lead に含まれていません`);
        const dots = s.emphasis ? `。この行の「${s.emphasis}」の文字の上にだけ、小さな${v.n.hi}の点（傍点）を 1 文字に 1 つずつ付ける` : '';
        out.push(`その下に、${v.muted}の中くらいの文字: ${say(s.lead)}${dots}`);
      }
      if (s.meta) out.push(`左下（下から 8%）に、${v.muted}の小さな文字（1 行ずつ）: ${say(s.meta)}`);
      out.push('質感: 洗練されたモダンなテック企業の表紙。平面的でシャープ。濁ったにじみ・ぼやけた光・ネオン・安っぽいグラデーションは使わない。');
      return out;
    },
  },
  closing: {
    title: '締め', tone: 'light', bg: 'plain', zone: 'closing', overlay: 'closing', required: ['heading'],
    body(s, v, say) {
      const out = [
        `画面の下端の中央から、横幅の 70% ほどの大きな半円が、昇る朝日のようにせり上がる（半円のいちばん上は上から 72% の位置）。半円は${v.sol}から${v.sol2}へのなめらかなグラデーションで、輪郭はくっきり。半円の外側に、同心円の細い線（淡い${v.n.sol}）が 3 本。半円の縁に沿って、小さな正方形の粒がいくつか舞い上がる。${s.visual || ''}`,
        '文字は上から 26%〜66% の間に、中央揃えで置く。文字は半円にかけない。',
        `見出し（${v.text}、大きく太く ${lineCount(s.heading)} 行）: ${say(s.heading)}`,
      ];
      if (s.sub) out.push(`その下（${v.muted}、中くらい）: ${say(s.sub)}`);
      out.push(`その下に短く細い${v.hi}の横線。`);
      if (s.contact) out.push(`その下（${v.muted}、小さく、1 行ずつ）: ${say(s.contact)}`);
      out.push('質感: 洗練されたモダンなテック企業の資料。平面的でシャープ。濁ったにじみ・ぼやけた光は使わない。');
      return out;
    },
  },
};
