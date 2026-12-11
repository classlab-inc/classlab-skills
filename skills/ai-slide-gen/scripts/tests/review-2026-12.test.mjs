// 2026-12-04 の見直し（過去の指摘 181 件）で直した雛形のテスト:
// 表の記号・custom の見出し・イラストの多様化・黄色の地のロゴ欄・ステッパー・年表・3 列の比較
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSlide } from '../lib/layouts.mjs';
import { loadTheme } from '../lib/theme.mjs';
import { pickPose, POSES } from '../lib/layouts/scene.mjs';

const POP = await loadTheme('pop');
const POP_CL = await loadTheme('pop-classlab');
const POP_PU = await loadTheme('pop-purple');
const TECH = await loadTheme('tech');
const SUNRISE = await loadTheme('sunrise');

const OLD_COVER = '虫眼鏡で書類を調べる人、ノート PC で作業する人';
const OLD_SECTION = '書類とノート PC を前に、前向きに考える人';
const OLD_CLOSING = '日本人の 4 人が笑顔で手を振ったり、ノート PC を見せ合ったりしている';

// ---- 表 ----
test('table: 文字だけのセルには記号の指示を出さず、記号を描かないと書く', () => {
  const b = buildSlide({ layout: 'table', heading: 'レベルで変わること', columns: ['Lv.1', 'Lv.2'], rows: [{ label: 'くじ', cells: ['33 → 25', '6 → 27'] }] }, POP);
  assert.ok(!b.prompt.includes('○ は'), '記号の色の指示が残っている');
  assert.ok(!b.prompt.includes('記号は大きめ'));
  assert.match(b.prompt, /○・△・✕[^。]*描かない/);
});

test('table: 記号のセルがあるときだけ記号の指示を出す', () => {
  const b = buildSlide({ layout: 'table', heading: '比べる', columns: ['A', 'B'], rows: [{ label: '速さ', cells: ['○', '△'] }] }, POP);
  assert.ok(b.prompt.includes('○ は'));
});

// ---- custom ----
test('custom: heading があれば見出しと英字ラベルを付け、照合する文字に入れる', () => {
  const b = buildSlide({ layout: 'custom', label: 'DFD', heading: '文脈図', prompt: '中央に円', expect: ['研修'] }, TECH);
  assert.ok(b.expect.includes('文脈図'));
  assert.ok(b.expect.includes('DFD') || b.optional.includes('DFD'));
  assert.match(b.prompt, /上から 22%/);
});

test('custom: heading が無ければ今までどおり prompt だけ', () => {
  const b = buildSlide({ layout: 'custom', prompt: '中央に円', expect: ['研修'] }, TECH);
  assert.deepEqual(b.expect, ['研修']);
});

// ---- イラストの多様化 ----
test('pop 系の表紙・章扉・締めは、固定の絵の文を使わず、見出しから場面を作る', () => {
  for (const theme of [POP, POP_CL, POP_PU]) {
    const c = buildSlide({ layout: 'cover', heading: ['研修の', '業務フロー'] }, theme);
    const s = buildSlide({ layout: 'section', number: '01', heading: '練習の進め方' }, theme);
    const e = buildSlide({ layout: 'closing', heading: '図で合わせてから始める' }, theme);
    assert.ok(!c.prompt.includes(OLD_COVER), `${theme.id} cover`);
    assert.ok(!s.prompt.includes(OLD_SECTION), `${theme.id} section`);
    assert.ok(!e.prompt.includes(OLD_CLOSING), `${theme.id} closing`);
    assert.ok(c.prompt.includes('研修の業務フロー'), `${theme.id} cover に見出しの場面がない`);
  }
});

test('visual を書けば、それをそのまま絵にする', () => {
  const c = buildSlide({ layout: 'cover', heading: '題名', visual: '鍵を渡す 2 人' }, POP);
  assert.ok(c.prompt.includes('鍵を渡す 2 人'));
});

test('構図は見出しから決まり、同じ見出しなら同じ（作り直しを増やさない）、違えば散らばる', () => {
  assert.equal(pickPose('研修の業務フロー'), pickPose('研修の業務フロー'));
  const heads = ['研修の業務フロー', '電気の申込', 'AI重説', '社外から社内サーバー', 'ガスの開栓', '水道の手続き', 'ネット回線', '引越しの段取り'];
  const poses = new Set(heads.map((h) => pickPose(h)));
  assert.ok(poses.size >= 4, `構図が ${poses.size} 種類しか出ない`);
  assert.ok(POSES.every((p) => !p.includes('ノート PC の前に座る')));
});

test('deck の motifs を、絵の小物の例として渡す', () => {
  const c = buildSlide({ layout: 'cover', heading: '題名' }, POP, { motifs: ['鍵', '引越しの段ボール'] });
  assert.ok(c.prompt.includes('鍵・引越しの段ボール'));
});

test('人物の絵を描く枚には、同じ人物を使い回さない決まりを付ける（図の型と tech には付けない）', () => {
  const msg = buildSlide({ layout: 'message', heading: '任せる', body: ['電話で1回'] }, POP);
  assert.match(msg.prompt, /同じ人物を使い回さない/);
  const cards = buildSlide({ layout: 'cards', heading: '特長', cards: [{ icon: '鍵', title: 'すぐ使える' }, { icon: '電話', title: '電話で受付' }] }, POP);
  assert.doesNotMatch(cards.prompt, /同じ人物を使い回さない/, 'アイコンだけの cards に人物を誘わない');
  const table = buildSlide({ layout: 'table', heading: '表', columns: ['A', 'B'], rows: [{ label: '行', cells: ['文字', '文字'] }] }, POP);
  assert.doesNotMatch(table.prompt, /同じ人物を使い回さない/, '表に人物を誘わない');
  const quote = buildSlide({ layout: 'quote', heading: '声', quote: ['とても楽になった'], name: '管理会社 A 様' }, POP);
  assert.doesNotMatch(quote.prompt, /同じ人物を使い回さない/, 'quote は人物を描かない型');
  const arch = buildSlide({ layout: 'arch', heading: '構成', columns: [{ nodes: ['A'] }, { nodes: ['B'] }], edges: [{ from: 'A', to: 'B' }] }, POP);
  assert.doesNotMatch(arch.prompt, /同じ人物を使い回さない/);
  const techCards = buildSlide({ layout: 'cards', heading: '特長', cards: [{ icon: '鍵', title: 'すぐ使える' }, { icon: '電話', title: '電話で受付' }] }, TECH);
  assert.doesNotMatch(techCards.prompt, /同じ人物を使い回さない/);
});

test('pop 系の参照画像の指示は、参照画像の人物・小物・場面を写さないと書く', () => {
  for (const theme of [POP, POP_CL, POP_PU]) {
    assert.match(theme.referenceInstruction, /参照画像の人物/, theme.id);
    assert.doesNotMatch(theme.referenceInstruction, /人物の描き方/, theme.id);
  }
});

test('帯と絵の言い回しに、決め打ちの小物（書類・ノート PC・建物）を書かない', () => {
  for (const theme of [POP, POP_CL, POP_PU, SUNRISE]) {
    assert.doesNotMatch(theme.phrases.banner, /書類の小さな/, `${theme.id} banner`);
    assert.doesNotMatch(theme.phrases.picture, /書類・ノート PC・建物/, `${theme.id} picture`);
    assert.doesNotMatch(theme.phrases.future, /ノート PC/, `${theme.id} future`);
  }
});

// ---- 黄色の地のロゴ欄 ----
test('pop の黄色の地では、ロゴの場所を黄色の地のままにし、白い四角を描かせない', () => {
  const c = buildSlide({ layout: 'cover', heading: '題名' }, POP);
  assert.match(c.prompt, /黄色の地のまま/);
  assert.ok(!c.prompt.includes('ほぼ白の背景のままにする'));
});

// ---- ステッパー ----
test('stepper: 右上に現在地を描き、今の段階を強調する', () => {
  const b = buildSlide({ layout: 'cards', heading: 'STEP 2 確かめる', cards: [{ icon: '虫眼鏡', title: '見比べる' }, { icon: '印', title: '直す' }], stepper: { steps: ['入れる', '確かめる', '印刷する'], current: 2 } }, POP);
  assert.match(b.prompt, /右上/);
  assert.ok(b.prompt.includes('「確かめる」'));
  assert.ok(b.optional.includes('入れる'));
});

test('stepper: current が範囲外なら止める', () => {
  assert.throws(() => buildSlide({ layout: 'statement', heading: 'x', stepper: { steps: ['a', 'b'], current: 3 } }, POP), /stepper/);
});

// ---- 年表と 3 列の比較 ----
test('timeline variant chronicle: 出来事ごとに 何を・どんな問題・影響 の 3 段', () => {
  const b = buildSlide({ layout: 'timeline', variant: 'chronicle', heading: 'AIの1年', events: [
    { date: '3月', title: '数学の証明', problem: '未解決の問題', impact: '研究が早まる' },
    { date: '7月', title: '新薬の候補', problem: '探索に10年', impact: '開発が短く' },
    { date: '11月', title: '音声の対話', problem: '電話の待ち', impact: '窓口が24時間' },
  ] }, POP);
  for (const w of ['数学の証明', '未解決の問題', '研究が早まる', '3月']) assert.ok(b.expect.includes(w), w);
  assert.match(b.prompt, /左から右/);
});

test('compare variant three: 前・案・後の 3 列', () => {
  const b = buildSlide({ layout: 'compare', variant: 'three', heading: '何が変わるか', before: { items: ['手で写す'] }, middle: { label: '案', items: ['AIが下書き'] }, after: { items: ['確かめるだけ'] } }, POP);
  for (const w of ['手で写す', 'AIが下書き', '確かめるだけ', '案']) assert.ok(b.expect.includes(w), w);
  assert.match(b.prompt, /3 枚/);
});

// ---- 新しい図の型の文字数の点検（2026-12-04） ----
import { lintSlide } from '../lib/lint.mjs';
test('新しい図の型は図の目安で数え、url・lane・area などの値を文字数に入れない', () => {
  const steps = Array.from({ length: 12 }, (_, i) => ({ label: `手順${i + 1}`, url: `https://example.com/very/long/path/${i}`, who: '新人' }));
  const w = lintSlide({ layout: 'overview', heading: '全体像', groups: [{ label: '練習', steps: steps.slice(0, 6) }, { label: 'テスト', steps: steps.slice(6) }] }, POP);
  assert.ok(!w.some((x) => x.includes('文字の合計')), w.join(' / '));
  const sw = lintSlide({ layout: 'swimlane', heading: '流れ', lanes: ['上長', '新人'], nodes: [{ id: 'a', label: '指示', lane: '上長', col: 1 }, { id: 'b', label: '練習', lane: '新人', col: 2 }], edges: [{ from: 'a', to: 'b', route: 'below' }] }, POP);
  assert.ok(!sw.some((x) => /上長新人|below/.test(x)));
});


// ---- 2026-12-04 レビューの指摘 ----
test('visual を書いた枚には、構図を押し付けない（人物を使い回さない決まりだけ）', () => {
  const m = buildSlide({ layout: 'message', heading: '任せる', body: ['電話で1回'], visual: '鍵を渡す 2 人' }, POP);
  assert.ok(m.prompt.includes('鍵を渡す 2 人'));
  assert.doesNotMatch(m.prompt, /構図は .*を基本にする/);
  assert.match(m.prompt, /同じ人物を使い回さない/);
});

test('絵の話題は「」で囲まず、絵の中に書かないと明記する', () => {
  const c = buildSlide({ layout: 'cover', heading: '研修の業務フロー' }, POP);
  assert.doesNotMatch(c.prompt, /「研修の業務フロー」の内容/);
  assert.match(c.prompt, /絵の中に書かない/);
});

test('人物の決まりは、テーマの髪と服の色の指定と食い違わない（色は変えない）', () => {
  const m = buildSlide({ layout: 'message', heading: '任せる', body: ['電話で1回'] }, POP);
  assert.doesNotMatch(m.prompt, /服の色/);
});

test('構図の選び方を固定する（選び方を変えたら気づけるように）', () => {
  assert.equal(pickPose('研修の業務フロー'), pickPose('研修の業務フロー'));
  assert.equal(POSES.length, 12);
  assert.equal(pickPose('引越しの手続きを、電話1本で。'), POSES[(() => { let h = 5381; for (const ch of '引越しの手続きを、電話1本で。') h = ((h * 33) ^ ch.codePointAt(0)) >>> 0; return h % 12; })()]);
});

test('motifs は文字列でも受け、配列でも文字列でもなければ LayoutError', () => {
  const c = buildSlide({ layout: 'cover', heading: '題名' }, POP, { motifs: '鍵' });
  assert.ok(c.prompt.includes('例: 鍵'));
  assert.throws(() => buildSlide({ layout: 'cover', heading: '題名' }, POP, { motifs: 3 }), /motifs/);
});

test('lint: 描く文字の項目（flowchart の exit.box・swimlane の lanes・stepper）は今も点検する', () => {
  const fc = lintSlide({ layout: 'flowchart', heading: '流れ', nodes: [{ label: 'a', type: 'start' }, 'b', { label: 'c', type: 'decision' }], exit: { from: 3, label: 'いいえ', box: '業界初の仕組み' } }, POP);
  assert.ok(fc.some((x) => x.includes('業界初')), fc.join(' / '));
  const sw = lintSlide({ layout: 'swimlane', heading: '流れ', lanes: ['業界初の部署', '新人'], nodes: [{ id: 'a', label: '指示', lane: '新人', col: 1 }, { id: 'b', label: '練習', lane: '新人', col: 2 }], edges: [{ from: 'a', to: 'b' }] }, POP);
  assert.ok(sw.some((x) => x.includes('業界初')), sw.join(' / '));
  const st = lintSlide({ layout: 'statement', heading: '一言', stepper: { steps: ['業界初', 'b'], current: 1 } }, POP);
  assert.ok(st.some((x) => x.includes('業界初')), st.join(' / '));
});

test('table: 記号と文字が混ざったセル（◎ 対応）は記号ありとして扱う。1 字の「-」は記号にしない', () => {
  const mixed = buildSlide({ layout: 'table', heading: '表', columns: ['A', 'B'], rows: [{ label: '行', cells: ['◎ 対応', '文字'] }] }, POP);
  assert.doesNotMatch(mixed.prompt, /記号、アイコン、イラストは描かない/);
  const dash = buildSlide({ layout: 'table', heading: '表', columns: ['A', 'B'], rows: [{ label: '行', cells: ['-', '文字'] }] }, POP);
  assert.ok(!dash.prompt.includes('○ は'));
});

test('compare three: middle が無い・空なら止め、確かめる項目に案の列を入れる。lint は middle も数える', () => {
  assert.throws(() => buildSlide({ layout: 'compare', variant: 'three', heading: 'x', before: { items: ['a'] }, after: { items: ['b'] } }, POP), /middle/);
  assert.throws(() => buildSlide({ layout: 'compare', variant: 'three', heading: 'x', before: { items: ['a'] }, middle: { items: [] }, after: { items: ['b'] } }, POP), /middle/);
  assert.throws(() => buildSlide({ layout: 'compare', variant: 'four', heading: 'x', before: { items: ['a'] }, after: { items: ['b'] } }, POP), /variant/);
  const b = buildSlide({ layout: 'compare', variant: 'three', heading: 'x', before: { items: ['a'] }, middle: { items: ['m'] }, after: { items: ['b'] } }, POP);
  assert.ok(b.review.some((r) => r.includes('案')));
  const w = lintSlide({ layout: 'compare', variant: 'three', heading: 'x', before: { items: ['a'] }, middle: { items: ['とても長い箇条書きの文がここに入って上限を超える'] }, after: { items: ['b'] } }, POP);
  assert.ok(w.some((x) => x.includes('とても長い')), w.join(' / '));
});

test('timeline chronicle: events が 1 個・7 個なら止める', () => {
  const ev = (n) => Array.from({ length: n }, (_, i) => ({ date: `${i + 1}月`, title: `t${i}` }));
  assert.throws(() => buildSlide({ layout: 'timeline', variant: 'chronicle', heading: 'x', events: ev(1) }, POP), /2〜6/);
  assert.throws(() => buildSlide({ layout: 'timeline', variant: 'chronicle', heading: 'x', events: ev(7) }, POP), /2〜6/);
});

test('custom: 見出しが expect に 1 行でまとめて書かれていても、二重にしない', () => {
  const b = buildSlide({ layout: 'custom', heading: ['一行目', '二行目'], prompt: '図', expect: ['一行目二行目', '本文'] }, TECH);
  assert.equal(b.expect.filter((x) => x.includes('一行目')).length, 1);
  assert.ok(!b.expect.includes('一行目二行目'));
});

test('stepper: 空の段は止め、締めの枚（ロゴが上の中央）には付けられない', () => {
  assert.throws(() => buildSlide({ layout: 'statement', heading: 'x', stepper: { steps: ['a', null], current: 1 } }, POP), /stepper/);
  assert.throws(() => buildSlide({ layout: 'closing', heading: 'x', stepper: { steps: ['a', 'b'], current: 1 } }, POP), /stepper/);
});

test('予約領域の埋め方: 地の色の指示が無いテーマは明暗の指示に戻る', () => {
  const t = buildSlide({ layout: 'cards', heading: '特長', cards: [{ icon: '鍵', title: 'すぐ' }, { icon: '電話', title: '電話' }] }, TECH);
  assert.ok(t.prompt.includes('白の背景（薄い方眼のまま）にする'));
});

import { lintDeck } from '../lib/lint.mjs';
test('lintDeck: defaults に visual を書くと、全枚が同じ絵になると警告する', () => {
  const out = lintDeck({ defaults: { visual: 'ノート PC の前の人' }, slides: [{ layout: 'cover', heading: 'x' }, { layout: 'message', heading: 'y', body: ['z'] }] }, POP);
  assert.ok(out.some((x) => JSON.stringify(x).includes('同じ絵')), JSON.stringify(out));
  const ok = lintDeck({ slides: [{ layout: 'cover', heading: 'x' }, { layout: 'message', heading: 'y', body: ['z'] }] }, POP);
  assert.ok(!ok.some((x) => JSON.stringify(x).includes('同じ絵')));
});
