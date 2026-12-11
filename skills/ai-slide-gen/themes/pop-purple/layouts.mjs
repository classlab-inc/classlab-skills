// pop-purple テーマの表紙・章扉・締め: pop と同じ構成で、地は白。題名・見出しは紫、補足は黒、下線は山吹（2026-12-01 ユーザー「紫背景は微妙なので、ベースを白・メインを紫・アクセントを山吹」）
import { fail, lineCount } from '../../scripts/lib/layouts/helpers.mjs';
import { sceneOf } from '../../scripts/lib/layouts/scene.mjs';

const ILLUST = 'フラットな線画のイラスト（均一な太さの黒い輪郭線、白・紫・山吹・薄い灰色の塗り。紫を主に、山吹は差し色として少し）';
const TITLE = '紫（#7B2CBF）';

export const LAYOUTS = {
  cover: {
    title: '表紙', people: true, tone: 'light', bg: 'plain', zone: 'cover', overlay: 'cover', required: ['heading'],
    body(s, v, say, sayOptional, ctx = {}) {
      const out = ['左 50% に文字を左揃えで置く（左端から 5%）。右 48% は大きなイラスト。文字とイラストは重ねない。'];
      if (s.lead) {
        if (s.emphasis && !String(s.lead).includes(s.emphasis)) fail('cover', `emphasis「${s.emphasis}」が lead に含まれていません`);
        out.push(`上から 18% のあたりに、${v.text}の太字の中くらいの一文: ${say(s.lead)}。この一文の下に、文字の幅と同じ長さの山吹の細い下線`);
      }
      out.push(`その下に、${TITLE}の極太のとても大きな題名（${lineCount(s.heading)} 行、画面の幅の 42% ほどを占める大きさ）: ${say(s.heading)}`);
      if (s.tag !== '') out.push(`その下に、${v.text}の太字の中くらいの文字: ${say(s.tag || 'ご提案資料')}`);
      if (s.meta) out.push(`右下（下から 5%、右端から 3%）に、${v.text}の小さな文字（1 行ずつ）: ${say(s.meta)}`);
      out.push(`右 48% に、大きな${ILLUST}: ${sceneOf(s, { motifs: ctx.motifs })}。人物は黒髪で、紫や山吹や白の服。周りに山吹の短い集中線。`);
      return out;
    },
  },
  section: {
    title: '章扉', people: true, tone: 'light', bg: 'plain', zone: 'footer', overlay: 'footer', required: ['number', 'heading'],
    body(s, v, say, sayOptional, ctx = {}) {
      const out = [
        '左 55% に文字を左揃えで置く（左端から 6%、縦の中央）。右 40% はイラスト。',
        `紫の大きな丸の中に、白の極太の数字: ${say(s.number)}`,
        `その下に、${TITLE}の極太の大きな見出し（${lineCount(s.heading)} 行）: ${say(s.heading)}`,
      ];
      if (s.sub) out.push(`その下に、${v.text}の太字の中くらいの文字: ${say(s.sub)}`);
      out.push(`右 40% に、${ILLUST}: ${sceneOf(s, { motifs: ctx.motifs })}。`);
      return out;
    },
  },
  closing: {
    title: '締め', people: true, tone: 'light', bg: 'plain', zone: 'closing', overlay: 'closing', required: ['heading'],
    body(s, v, say, sayOptional, ctx = {}) {
      const out = [
        '文字は上から 26%〜58% の間に、中央揃えで置く（見出しの上端は上から 26% より下。上の 22% はロゴのために何も置かない）。下の 38% は横長のイラスト。文字とイラストは重ねない。',
        `見出し（${TITLE}、極太で大きく ${lineCount(s.heading)} 行）: ${say(s.heading)}`,
      ];
      if (s.sub) out.push(`その下（${v.text}、太字の中くらい）: ${say(s.sub)}`);
      out.push('その下に短く太い山吹の横線。');
      if (s.contact) out.push(`その下（${v.text}、小さく、1 行ずつ）: ${say(s.contact)}`);
      out.push(`画面の下の 38% に、横長の${ILLUST}: ${sceneOf(s, { motifs: ctx.motifs })}。`);
      return out;
    },
  },
};
