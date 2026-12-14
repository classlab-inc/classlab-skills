// 字の幅の見積もり（engine/lib.js の textUnits。全角 1・半角 0.5）の今の値を固定する。
// 箱の大きさ・札の幅・字幕の字数・build の注意がみな、この値で決まる。値を変えると RAG の動画とどの型の並べ方も変わるので、
// 変えるときは承認を取ってから、このテストの値も直す（秒数は字数〈autoDur〉で決まり、この値では変わらない。確かめるのは check の DOM の検査）
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine } from '../helpers/engine.mjs';

const { META } = engine();
const PINNED = [
  ['', 0],
  ['ひらがな', 4],            // かな
  ['カタカナ', 4],
  ['漢字の幅', 4],            // 漢字
  ['RAG', 1.5],              // 英字（半角）
  ['abc 123', 3.5],          // 英数字と空白
  ['~!{}', 2],               // 0x7e までの記号
  ['ＲＡＧ', 3],              // 全角の英字
  ['ｶﾀｶﾅ', 2],               // 半角のカタカナ（0xff61〜0xff9f）
  ['｡ﾟ', 1],                 // 半角の句点・半濁点（範囲の両端）
  ['、。「」', 4],            // 全角の記号
  ['ベクトル検索（RAG）', 9.5], // まぜ書き
  ['✓ OK', 2.5],             // ✓ は全角に数える
  ['𠮷', 1],                 // サロゲートペアは 1 字
];

describe('textUnits の値（固定）', () => {
  PINNED.forEach(([s, n]) => test(`「${s}」は ${n}`, () => assert.equal(META.textUnits(s), n)));
  test('null・undefined は 0、数は字にして数える', () => {
    assert.equal(META.textUnits(null), 0);
    assert.equal(META.textUnits(undefined), 0);
    assert.equal(META.textUnits(12.5), 2);
  });
});

// 等幅の字（font: 'mono'）の見積もりが 2 つあった: nodes.js の箱の見積もり（半角 0.5 字の字は全部 0.6 字。半角カナも 0.6）と、
// lib.js の monoUnits（英数字と記号 0.6・半角カナ 0.5。線の札・型が使う）。箱の見積もりも monoUnits に寄せる（2026-12-10 のレビュー）
describe('等幅の字の見積もりは lib.js の monoUnits 1 つ', () => {
  const { EP } = engine();
  const LIB = EP.lib, ND = EP.nodes;
  const need = (label, font) => ND.contentNeed({ kind: 'text', w: 0, h: 200, label, size: 30, ...(font ? { font } : {}) }, [{ text: label, size: 30 }], false, META.MARGIN, META.textUnits).w;
  test('箱の見積もり（contentNeed）の等幅の字の幅は monoUnits と同じ（半角カナは 0.5 字、英数字は 0.6 字）', () => {
    const pad = need('', 'mono') === 0 ? need('ｱ') - LIB.textUnits('ｱ') * 30 : 0;
    for (const s of ['ｶﾀｶﾅ', 'abc 123', 'ｱｲ RAG', '漢字 ab']) {
      assert.ok(Math.abs(need(s, 'mono') - pad - LIB.monoUnits(s) * 30) < 1e-9, `「${s}」: ${need(s, 'mono') - pad} と ${LIB.monoUnits(s) * 30}`);
    }
    assert.equal(need('ｶﾀｶﾅ', 'mono'), need('ｶﾀｶﾅ'), '半角カナは等幅でも 0.5 字');
  });
});
