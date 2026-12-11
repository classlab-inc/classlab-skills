import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSlide } from '../lib/layouts.mjs';
import { lintSlide } from '../lib/lint.mjs';
import { loadTheme } from '../lib/theme.mjs';
import { makeVocabulary } from '../lib/vocabulary.mjs';
import { ENGINEERING_SAMPLES as S } from './fixtures/engineering-samples.mjs';

const STUB = {
  style: '共通スタイル文',
  referenceInstruction: '参照画像の指示',
  backgrounds: { light: '明るい背景', dark: '暗い背景', plain: '無地の背景', yellow: '黄色の背景' },
  zones: { footer: { text: '右下の隅は空ける' }, cover: { text: '表紙のロゴの場所は空ける' }, closing: { text: '中央の上部は空ける' } },
};
const POP = { ...(await loadTheme('pop')), ...STUB };
const TECH = { ...(await loadTheme('tech')), ...STUB };

const count = (list, x) => list.filter((l) => l === x).length;

test('図の型はすべて、人物を描かず、指定に無い矢印を描かない指示を付ける', () => {
  for (const [name, slide] of Object.entries(S)) {
    const b = buildSlide(slide, POP);
    assert.ok(b.prompt.includes('人物のイラストは描かない'), `${name}: 人物の禁止がない`);
    assert.ok(b.prompt.includes('指定した矢印のほかに矢印を描かない'), `${name}: 矢印の禁止がない`);
    assert.ok(b.review.length > 0, `${name}: 目で確かめることがない`);
  }
});

test('図の中で何度も指す箱の名前は、照合する文字に 1 回だけ入れる（番号で指す）', () => {
  const a = buildSlide(S.arch, POP);
  for (const l of ['C', 'W ×並列数', 'Q：PostgreSQL', 'CSVアップロード']) assert.equal(count(a.expect, l), 1, `arch: 「${l}」`);
  assert.ok(a.prompt.includes('番号は説明のため'));
  const f = buildSlide(S.flowchart, POP);
  for (const l of ['明細を1件処理', '同じ錠で次のジョブ？']) assert.equal(count(f.expect, l), 1, `flowchart: 「${l}」`);
  const s = buildSlide(S.state, POP);
  for (const l of ['queued', 'running']) assert.equal(count(s.expect, l), 1, `state: 「${l}」`);
  const g = buildSlide(S.gantt, POP);
  for (const l of S.gantt.ticks) assert.equal(count(g.expect, l), 1, `gantt: 「${l}」`);
});

test('arch: 列の位置から矢印の向きを決め、束・注記・円柱を描く', () => {
  const b = buildSlide(S.arch, POP);
  assert.match(b.prompt, /箱 4 から箱 5 へ[^。]*右向き/);
  assert.match(b.prompt, /箱 5 から円柱[^。]*下向き/);
  assert.match(b.prompt, /箱 4 から円柱[^。]*点線/);
  assert.ok(b.prompt.includes('トランプの束'));
  assert.ok(b.expect.includes('stgは無し') && b.expect.includes('RunTask') && b.expect.includes('take_next_work'));
  assert.ok(b.review.some((r) => r.includes('「C」→「W ×並列数」')));
});

test('arch: 不正な入力を例外にする', () => {
  assert.throws(() => buildSlide({ ...S.arch, columns: S.arch.columns.slice(0, 1) }, POP), /2〜4/);
  assert.throws(() => buildSlide({ ...S.arch, edges: [{ from: 'C', to: '無い箱' }] }, POP), /無い箱/);
  assert.throws(() => buildSlide({ ...S.arch, columns: [{ nodes: ['A'] }, { nodes: ['A'] }], edges: [{ from: 'A', to: 'A' }] }, POP), /重複/);
  assert.throws(() => buildSlide({ ...S.arch, columns: [{ nodes: ['1', '2', '3', '4', '5', '6'] }, { nodes: ['x'] }], edges: [{ from: '1', to: 'x' }] }, POP), /1〜5/);
});

test('flowchart: 戻りのループを左右に分け、出口の箱を描く', () => {
  const b = buildSlide(S.flowchart, POP);
  assert.match(b.prompt, /図形 5 の右の角から右へ出て[^。]*図形 4 の右辺/);
  assert.match(b.prompt, /図形 7 の左の角から左へ出て[^。]*図形 4 の左辺/);
  assert.match(b.prompt, /図形 7 の右の角から右へ伸びる矢印/);
  assert.ok(b.expect.includes('錠を返して終了') && b.expect.includes('いいえ') && b.expect.includes('はい'));
  assert.ok(b.prompt.includes('ひし形'));
});

test('flowchart: 不正なループ・出口を例外にする', () => {
  assert.throws(() => buildSlide({ ...S.flowchart, loops: [{ from: 3, to: 5, side: 'left' }] }, POP), /loops/);
  assert.throws(() => buildSlide({ ...S.flowchart, loops: [{ from: 5, to: 4, side: 'up' }] }, POP), /side/);
  assert.throws(() => buildSlide({ ...S.flowchart, loops: [{ from: 7, to: 4, side: 'right' }] }, POP), /exit/);
  assert.throws(() => buildSlide({ ...S.flowchart, nodes: ['a', 'b'] }, POP), /3〜8/);
});

test('state: 往復の遷移は上下の弧に分け、開始の点と警告の色を描く', () => {
  const b = buildSlide(S.state, POP);
  assert.match(b.prompt, /状態 1 から状態 2 へ[^。]*上に弧/);
  assert.match(b.prompt, /状態 2 から状態 1 へ[^。]*下に[^。]*弧/);
  assert.match(b.prompt, /状態 4 から状態 1 へ[^。]*点線/);
  assert.ok(b.prompt.includes('赤（#E6245A）'), '既定の警告の色');
  assert.ok(b.expect.includes('受付'));
  assert.throws(() => buildSlide({ ...S.state, transitions: [{ from: 'queued', to: 'x', label: 'a' }] }, POP), /x/);
  assert.throws(() => buildSlide({ ...S.state, states: [{ name: 'a', pos: 'left' }, { name: 'b', pos: 'left' }], transitions: [{ from: 'a', to: 'b' }], start: undefined }, POP), /pos/);
});

test('gantt: 棒の端を目盛りからの位置と画面の位置で書く', () => {
  const b = buildSlide(S.gantt, POP);
  // 軸は横幅の 20〜95%。0.7 目盛り = 20 + 75 × 0.7 / 7 = 27.5 → 28%
  assert.match(b.prompt, /18時の目盛りから次の目盛りへ 70% 進んだ位置（画面の左から 28%）/);
  assert.match(b.prompt, /15時の目盛りの真上（画面の左から 95%）/);
  assert.ok(b.prompt.includes('✕印'));
  assert.ok(b.review.some((r) => r.includes('W #1')));
  assert.throws(() => buildSlide({ ...S.gantt, rows: [{ label: 'x', bars: [{ from: 3, to: 2 }] }] }, POP), /from/);
  assert.throws(() => buildSlide({ ...S.gantt, rows: [{ label: 'x', bars: [{ from: 0, to: 9 }] }] }, POP), /範囲/);
});

test('tree・delta・contrast・options: 数の範囲を守り、警告・おすすめを描き分ける', () => {
  assert.throws(() => buildSlide({ ...S.tree, branches: [{ title: 'a' }] }, POP), /2〜5/);
  assert.throws(() => buildSlide({ ...S.delta, rows: [S.delta.rows[0]] }, POP), /2〜5/);
  assert.throws(() => buildSlide({ ...S.contrast, left: { label: 'x', steps: ['1', '2', '3', '4', '5', '6'] } }, POP), /2〜5/);
  assert.throws(() => buildSlide({ ...S.options, options: [S.options.options[0]] }, POP), /2〜3/);
  assert.throws(() => buildSlide({ ...S.options, options: [{ ...S.options.options[0], side: { of: 9, label: 'Q' } }, S.options.options[1]] }, POP), /side/);
  const d = buildSlide(S.delta, POP);
  assert.equal(count(d.expect, '変える'), 1);
  assert.ok(d.prompt.includes('赤（#E6245A）'));
  const o = buildSlide(S.options, POP);
  assert.ok(o.expect.includes('おすすめ'));
});

test('警告の色はテーマが持たなければ赤、持てばテーマの色', () => {
  const base = POP;
  assert.equal(base.v.warn, '赤（#E6245A）');
  assert.notEqual(TECH.v.warn, undefined);
  const v = makeVocabulary({ colors: { ...base.colors, warn: { name: '朱色', hex: '#D9333F' } }, phrases: base.phrases, steps: base.steps });
  assert.equal(v.warn, '朱色（#D9333F）');
});

test('lint: 図の型は文字の目安を広げ、矢印の数が多すぎれば指摘する', () => {
  for (const [name, slide] of Object.entries(S)) assert.deepEqual(lintSlide(slide, POP), [], name);
  const many = Array.from({ length: 11 }, () => ({ from: 'C', to: '外部サイト' }));
  assert.ok(lintSlide({ ...S.arch, edges: many }, POP).some((w) => w.includes('矢印')));
});

test('tech テーマ: 英字ラベルを使い、表紙と締めは濃い地、pop・sunrise の色名を残さない', () => {
  const words = ['黄色', 'アンバー', 'オレンジ', 'ブルー', '朝日', 'undefined', '[object'];
  for (const [name, slide] of Object.entries(S)) {
    const b = buildSlide(slide, TECH);
    for (const w of words) assert.ok(!b.prompt.includes(w), `${name} に「${w}」が残っている`);
  }
  assert.ok(buildSlide(S.arch, TECH).expect.includes('ARCHITECTURE'));
  assert.ok(buildSlide(S.arch, TECH).prompt.includes('16:9 の技術資料のスライド'), 'tech は技術資料として描く');
  assert.ok(buildSlide(S.arch, POP).prompt.includes('16:9 の営業資料のスライド'), 'pop は営業資料のまま（既存の資料の印を変えない）');
  for (const k of ['cover', 'closing']) {
    const b = buildSlide(k === 'cover' ? { layout: 'cover', heading: 'ジョブ制御ガイド' } : { layout: 'closing', heading: '止まらない仕組みへ' }, TECH);
    assert.equal(b.tone, 'dark', k);
    assert.ok(b.prompt.includes('暗い背景'), k);
  }
});

test('レビュー対応: arch の矢印の参照・自己ループ・重複・名前の欠けを例外にする', () => {
  const { store, ...noStore } = S.arch;
  assert.throws(() => buildSlide({ ...noStore, edges: [{ to: 'C' }] }, POP), /from/);
  assert.throws(() => buildSlide({ ...S.arch, edges: [{ from: 'C', to: 'C' }] }, POP), /同じ/);
  assert.throws(() => buildSlide({ ...S.arch, edges: [{ from: 'C', to: '外部サイト' }, { from: 'C', to: '外部サイト' }] }, POP), /重複/);
  assert.throws(() => buildSlide({ ...S.arch, columns: [{ nodes: [{}] }, { nodes: ['x'] }], edges: [{ from: 'x', to: 'x2' }] }, POP), /label/);
  assert.throws(() => buildSlide({ ...S.arch, columns: [{ nodes: [null] }, { nodes: ['x'] }] }, POP), /columns\[0\]/);
  const both = buildSlide({ ...S.arch, edges: [...S.arch.edges, { from: '外部サイト', to: 'W ×並列数' }] }, POP);
  assert.ok(both.prompt.includes('逆向きの矢印と重ならない'));
});

test('レビュー対応: state は自己ループを例外にし、文字列の状態を受け付け、間の状態をまたぐ矢印は弧にする', () => {
  assert.throws(() => buildSlide({ ...S.state, transitions: [{ from: 'queued', to: 'queued' }] }, POP), /同じ/);
  const strings = buildSlide({ layout: 'state', heading: '状態', states: ['A', 'B'], transitions: [{ from: 'A', to: 'B' }] }, POP);
  assert.ok(strings.expect.includes('A') && strings.expect.includes('B'));
  assert.throws(() => buildSlide({ layout: 'state', heading: '状態', states: ['A', null], transitions: [{ from: 'A', to: 'A' }] }, POP), /states\[1\]/);
  const skip = buildSlide({ ...S.state, transitions: [{ from: 'queued', to: 'done', label: '一気に完了' }] }, POP);
  assert.match(skip.prompt, /状態 1 から状態 3 へ[^。]*弧/);
  assert.doesNotMatch(skip.prompt, /状態 1 から状態 3 へ、まっすぐ/);
});

test('レビュー対応: delta の強調ラベルは changeTag で、見出しの tag と混ざらない', () => {
  const b = buildSlide({ ...S.delta, tag: '例', changeTag: '変更' }, POP);
  assert.equal(count(b.expect, '例'), 1);
  assert.equal(count(b.expect, '変更'), 1);
  assert.equal(count(b.expect, '変える'), 0);
});

test('レビュー対応: flowchart・gantt・tree・options・contrast の欠けた値と不正な種類を例外にする', () => {
  assert.throws(() => buildSlide({ ...S.flowchart, nodes: [...S.flowchart.nodes.slice(0, 6), { label: 'x', type: 'dec' }] }, POP), /type/);
  assert.throws(() => buildSlide({ ...S.flowchart, loops: [], exit: undefined, nodes: ['a', 'b', { label: 'c', type: 'decision', yes: 'はい' }] }, POP), /yes/);
  assert.throws(() => buildSlide({ ...S.flowchart, nodes: [null, 'b', 'c'], loops: [], exit: undefined }, POP), /nodes\[0\]/);
  assert.throws(() => buildSlide({ ...S.gantt, rows: [{ bars: [{ from: 0, to: 1 }] }] }, POP), /label/);
  assert.throws(() => buildSlide({ ...S.gantt, rows: [null] }, POP), /rows\[0\]/);
  assert.ok(buildSlide({ ...S.tree, branches: ['理由A', '理由B'] }, POP).expect.includes('理由A'));
  assert.throws(() => buildSlide({ ...S.options, options: [null, S.options.options[1]] }, POP), /options\[0\]/);
  assert.throws(() => buildSlide({ ...S.contrast, right: { label: 'x', steps: ['a', {}] } }, POP), /label/);
});

test('レビュー対応: lint は state の開始ラベルと options の横の箱の文字も数える', () => {
  const long = 'あ'.repeat(260);
  assert.ok(lintSlide({ ...S.state, start: { to: 'queued', label: long } }, POP).some((w) => w.includes('文字の合計')));
  const opt = structuredClone(S.options);
  opt.options[0].side.label = '業界初の箱';
  assert.ok(lintSlide(opt, POP).some((w) => w.includes('業界初')));
});
