// tech テーマの表紙・章扉・締め: 濃紺の地に白の極太の文字と、細い線で描いた抽象的な構成図（文字なし）
import { fail, lineCount } from '../../scripts/lib/layouts/helpers.mjs';

const DIAGRAM_ART = '白と青とシアンの細い線で描いた、抽象的な構成図の線画（角丸の四角・円柱・ひし形を細い矢印でつないだもの。図の中に文字は書かない）';

export const LAYOUTS = {
  cover: {
    title: '表紙', tone: 'dark', bg: 'dark', zone: 'cover', overlay: 'cover', required: ['heading'],
    body(s, v, say) {
      const out = ['左 55% に文字を左揃えで置く（左端から 6%）。右 40% は線画の図。文字と図は重ねない。'];
      if (s.lead) {
        if (s.emphasis && !String(s.lead).includes(s.emphasis)) fail('cover', `emphasis「${s.emphasis}」が lead に含まれていません`);
        out.push(`上から 20% のあたりに、${v.hi}の等幅フォントの中くらいの一文: ${say(s.lead)}`);
      }
      out.push(`その下に、白の極太のとても大きな題名（${lineCount(s.heading)} 行、画面の幅の 48% ほどを占める大きさ）: ${say(s.heading)}`);
      out.push(`題名の左に、題名と同じ高さの${v.sol}の太い縦線。`);
      if (s.tag !== '') out.push(`その下に、${v.hi}の細い枠線の角丸のピル形のラベル、中に${v.hi}の等幅フォントの文字: ${say(s.tag || 'TECHNICAL NOTE')}`);
      if (s.meta) out.push(`右下（下から 5%、右端から 3%）に、${v.n.subOnDark}の等幅フォントの小さな文字（1 行ずつ）: ${say(s.meta)}`);
      out.push(`右 40% に、${s.visual || DIAGRAM_ART}。`);
      return out;
    },
  },
  section: {
    title: '章扉', tone: 'light', bg: 'plain', zone: 'footer', overlay: 'footer', required: ['number', 'heading'],
    body(s, v, say) {
      const out = [
        '左 60% に文字を左揃えで置く（左端から 6%、縦の中央）。右 34% は線画の図。',
        `${v.sol}の等幅フォントの極太の大きな数字: ${say(s.number)}`,
        `その下に、${v.text}の極太の大きな見出し（${lineCount(s.heading)} 行）。見出しの左に、見出しと同じ高さの${v.sol}の太い縦線: ${say(s.heading)}`,
      ];
      if (s.sub) out.push(`その下に、${v.muted}の中くらいの文字: ${say(s.sub)}`);
      out.push(`右 34% に、${s.visual || '濃紺と青の細い線で描いた、抽象的な構成図の線画（図の中に文字は書かない）'}。`);
      return out;
    },
  },
  closing: {
    title: '締め', tone: 'dark', bg: 'dark', zone: 'closing', overlay: 'closing', required: ['heading'],
    body(s, v, say) {
      const out = [
        '文字は上から 26%〜62% の間に、中央揃えで置く（見出しの上端は上から 26% より下。上の 22% はロゴのために何も置かない）。下の 30% は横長の線画の図。文字と図は重ねない。',
        `見出し（白、極太で大きく ${lineCount(s.heading)} 行）: ${say(s.heading)}`,
      ];
      if (s.sub) out.push(`その下（${v.n.subOnDark}、中くらい）: ${say(s.sub)}`);
      out.push(`その下に短く細い${v.hi}の横線。`);
      if (s.contact) out.push(`その下（${v.n.subOnDark}の等幅フォント、小さく、1 行ずつ）: ${say(s.contact)}`);
      out.push(`画面の下の 30% に、横長の${s.visual || DIAGRAM_ART}。`);
      return out;
    },
  },
};
