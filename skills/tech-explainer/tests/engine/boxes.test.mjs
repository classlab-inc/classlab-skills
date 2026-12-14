// 箱の部品（第 2 回）のテスト: B1 塗り・B2 輪郭と字の色・B3 輪・B4 旗・B5 表・B6 等幅・B7 右の字・B8 札の色・B9 角の丸み・B10 束・B11 solid の厚み。
// 見た目は check（DOM）と静止画で確かめる。ここは DOM を使わない計算（色の決め方 paintOf・形 shapeOf・厚みの有無・箱の見積もり）だけを見る。
// どの部品も「書いたときだけ効く」: 書かない箱は今と同じ値になること（回帰）を最初に見る。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine, plain } from '../helpers/engine.mjs';

const { META, EP } = engine();
const ND = EP.nodes, LIB = EP.lib;
const C = c => LIB.rgbStr(c);                  // 色（名前か RGB の配列）を比べられる文字にする
const mix = (a, b, p) => C(LIB.mixColor(a, b, p));
const LOOK = ND.LOOK;
const SKINS = ['idle', 'next', 'active', 'done', 'back', 'problem', 'plain'];
const box = extra => ({ id: 'n', kind: 'box', x: 100, y: 300, w: 200, h: 120, ...extra });
const need = (n, labels, willCheck = false) => plain(META.contentNeed(n, labels || [{ text: n.label, size: n.size }], willCheck, META.MARGIN, META.textUnits));

describe('箱の部品: 書かない箱は今のまま（回帰）', () => {
  test('どの状態でも、塗り・線・字・札・厚みの面の色が見た目の表（LOOK）のまま', () => {
    SKINS.forEach(s => {
      const v = LOOK[s], p = ND.paintOf(box(), v);
      assert.equal(C(p.fill), C(v.fill), `${s}: fill`);
      assert.equal(C(p.stroke), C(v.stroke), `${s}: stroke`);
      assert.equal(p.sw, v.sw, `${s}: sw`);
      assert.equal(C(p.fg), C(v.fg), `${s}: fg`);
      assert.equal(C(p.ac), C(v.ac), `${s}: ac`);
      assert.deepEqual(plain(p.tag.map(C)), [v.tgF, v.tgT, v.tgL].map(C), `${s}: tag`);
      assert.equal(C(p.side), mix(v.fill, 'shade', LIB.THEME.depth.side), `${s}: 厚みの面`);
      assert.equal(p.k, LIB.accentOf(v.fill), `${s}: 強調らしさ`);
    });
  });

  test('solid は今どおり線の色で塗り、thick は線を太くする', () => {
    const v = LOOK.plain;
    assert.equal(C(ND.paintOf(box({ solid: true }), v).fill), C(v.stroke));
    assert.equal(ND.paintOf(box({ thick: true }), v).sw, v.sw + ND.THICK);
  });

  test('角の丸みは今どおり 16px（panel は 22px）', () => {
    assert.match(ND.shapeOf(box()).d, /A16 16 /);
    assert.match(ND.shapeOf(box({ kind: 'panel' })).d, /A22 22 /);
  });
});

describe('B1 塗り（fill）', () => {
  test('塗りの名前: ink・gray・accent・warn・white と、accent を白に 7 割・gray を白に 7.5 割・ink を白に 4.5 割（muted。Git の main の段）寄せた tint', () => {
    ['white', 'ink', 'gray', 'accent', 'warn', 'accentTint', 'grayTint', 'muted'].forEach(f => assert.ok(ND.FILLS.includes(f), f));
    assert.equal(C(ND.paintColor('muted')), mix('ink', 'white', 0.45));
    assert.equal(C(ND.paintColor('accentTint')), mix('accent', 'white', 0.7));
    assert.equal(C(ND.paintColor('grayTint')), mix('gray', 'white', 0.75));
    assert.equal(C(ND.paintColor('ink')), C('ink'));
  });

  test('状態で塗りを変えない（active も塗りのまま、縁 5px と光）。idle だけは今の点線の白', () => {
    ['plain', 'next', 'active', 'done', 'back', 'problem'].forEach(s => {
      assert.equal(C(ND.paintOf(box({ fill: 'ink' }), LOOK[s]).fill), C('ink'), s);
    });
    const act = ND.paintOf(box({ fill: 'gray' }), LOOK.active);
    assert.equal(C(act.fill), C('gray'));
    assert.equal(act.sw, 5);
    assert.equal(act.glow, 1);
    const idle = ND.paintOf(box({ fill: 'ink' }), LOOK.idle);
    assert.equal(C(idle.fill), C('white'));
    assert.equal(idle.dash, 1);
  });

  test('idle との切り替えの途中は、塗りの色と白のあいだ', () => {
    const v = LIB.mixLook(LOOK.idle, LOOK.plain, 0.5);
    assert.equal(C(ND.paintOf(box({ fill: 'ink' }), v).fill), mix('ink', 'white', 0.5));
  });

  test('ink の塗りでは字（と ✓）を white に。ほかの塗りは ink、accent の塗りは onAccent。idle は灰', () => {
    ['plain', 'active', 'done'].forEach(s => assert.equal(C(ND.paintOf(box({ fill: 'ink' }), LOOK[s]).fg), C('white'), s));
    assert.equal(C(ND.paintOf(box({ fill: 'accentTint' }), LOOK.active).fg), C('ink'));
    assert.equal(C(ND.paintOf(box({ fill: 'accent' }), LOOK.plain).fg), C('onAccent'));
    assert.equal(C(ND.paintOf(box({ fill: 'ink' }), LOOK.idle).fg), C('gray'));
  });

  test('ink の塗りの厚みの面は ink を white に 4 割寄せた色（shade に混ぜると表の面と同じ色になるため）', () => {
    assert.equal(C(ND.paintOf(box({ fill: 'ink' }), LOOK.plain).side), mix('ink', 'white', 0.4));
    assert.equal(C(ND.paintOf(box({ fill: 'gray' }), LOOK.plain).side), mix('gray', 'shade', LIB.THEME.depth.side));
  });

  test('強調らしさ（label の mark と中の行の下線）は、塗った色で測る', () => {
    assert.equal(ND.paintOf(box({ fill: 'white' }), LOOK.active).k, 0);
    assert.equal(ND.paintOf(box({ fill: 'accent' }), LOOK.plain).k, 1);
  });

  test('frame にも書ける（帯の塗り。厚みは無いまま）', () => {
    const f = box({ kind: 'frame', fill: 'grayTint' });
    assert.equal(C(ND.paintOf(f, LOOK.plain).fill), C(ND.paintColor('grayTint')));
    assert.equal(ND.hasDepth(f), false);
  });
});

describe('B2 輪郭と字の色（tone）', () => {
  test('箱の warn: どの状態でも輪郭と名前が warn（active・idle・problem も）', () => {
    SKINS.forEach(s => {
      const p = ND.paintOf(box({ tone: 'warn' }), LOOK[s]);
      assert.equal(C(p.stroke), C('warn'), `${s}: stroke`);
      assert.equal(C(p.fg), C('warn'), `${s}: fg`);
    });
    assert.ok(ND.BOX_TONES.includes('warn') && ND.BOX_TONES.includes('gray') && ND.BOX_TONES.includes('muted'));
  });

  test('frame の gray: どの状態でも gray の 2px（active で強調の太い枠にしない）', () => {
    const f = box({ kind: 'frame', tone: 'gray' });
    const act = ND.paintOf(f, ND.CONTAINER_ACTIVE), pl = ND.paintOf(f, LOOK.plain);
    [act, pl].forEach(p => { assert.equal(C(p.stroke), C('gray')); assert.equal(p.sw, 2); });
  });

  test('字だけの箱（text）: muted は ink を white に 4.5 割寄せた灰、warn は warn', () => {
    assert.equal(C(ND.paintColor('muted')), mix('ink', 'white', 0.45));
    assert.equal(C(ND.paintOf(box({ kind: 'text', tone: 'muted' }), LOOK.plain).fg), mix('ink', 'white', 0.45));
    assert.equal(C(ND.paintOf(box({ kind: 'text', tone: 'warn' }), LOOK.plain).fg), C('warn'));
  });
});

describe('B3 輪（ring）', () => {
  const dot = extra => box({ shape: 'circle', w: 58, h: 58, ring: 'accent', ...extra });
  test('外から ink の縁 → 輪の色 → 白い中心。輪は状態で変えず、idle は白', () => {
    assert.equal(C(ND.paintOf(dot(), LOOK.plain).fill), C('accent'));
    assert.equal(C(ND.paintOf(dot(), LOOK.active).fill), C('accent'));
    assert.equal(C(ND.paintOf(dot(), LOOK.plain).stroke), C('ink'));
    assert.equal(C(ND.paintOf(dot(), LOOK.idle).fill), C('white'));
    // 白い中心は、縁の線（中心 2.5px・太さ 3px）の内側から 10px 入った円
    const s = ND.shapeOf(dot());
    assert.ok(s.core, '白い中心の形がある');
    assert.match(s.core, /^M14 29A15 15 /);
  });
  test('丸でない箱には中心を作らない', () => assert.equal(ND.shapeOf(box({ ring: 'accent' })).core, undefined));
});

describe('B4 旗（shape: flag）', () => {
  test('右端がとがった五角形（とがりの深さは高さ×0.35）', () => {
    const n = box({ shape: 'flag', w: 200, h: 60 }), d = ND.shapeOf(n).d;
    const tip = (60 - 5) * 0.35;
    assert.ok(d.includes(`H${(197.5 - tip).toFixed(2)}`), d);
    assert.ok(d.includes('L197.5 30'), `とがりの先: ${d}`);
  });
  test('字は左寄せ', () => assert.equal(ND.labelAlign(box({ shape: 'flag' })), 'left'));
  test('見積もりは、四角の部分の幅にとがりの深さを足す', () => {
    const base = { kind: 'box', x: 0, y: 0, w: 200, h: 60, label: 'v2.1', size: 24 };
    assert.ok(Math.abs(need({ ...base, shape: 'flag' }).w - (need(base).w + 60 * 0.35)) < 1e-6);
  });
});

describe('B5 表（kind: table）', () => {
  const tbl = extra => box({ kind: 'table', label: '申込', w: 360, h: 240, lines: [{ id: 'a', text: 'id' }, { id: 'b', text: '氏名' }], ...extra });
  test('表全体は塗らない。帯は accentTint、active で accent、idle で白。active は枠 5px', () => {
    const pl = ND.paintOf(tbl(), LOOK.plain), act = ND.paintOf(tbl(), LOOK.active), idle = ND.paintOf(tbl(), LOOK.idle);
    assert.equal(C(act.fill), C('white'));
    assert.equal(act.sw, 5);
    assert.equal(C(pl.band), C(ND.paintColor('accentTint')));
    assert.equal(C(act.band), C('accent'));
    assert.equal(C(idle.band), C('white'));
    assert.equal(C(act.bandFg), C('onAccent'));
    assert.equal(C(pl.bandFg), C('ink'));
    assert.equal(act.k, 0, '中の行は白地の上なので、active の行はマーカー（下線にしない）');
  });
  test('帯の形: 上の角を丸め、帯の高さで横に切る。高さは名前の字から', () => {
    const n = tbl({ size: 28 }), s = ND.shapeOf(n), bh = ND.tableBand(n);
    assert.equal(bh, Math.round(28 * 1.25) + 24);
    assert.ok(s.band && s.band.includes(`V${bh}`), s.band);
    assert.match(s.band, /A16 16 /);
  });
  test('見積もりに帯・行の区切りのすき間・上下の余白が入る（行が 1 つ増えると 行の高さ＋12px 増える）', () => {
    const one = need(tbl({ lines: [{ id: 'a', text: 'id' }] })), two = need(tbl());
    const row = 24 * 1.3 + 10;
    assert.ok(Math.abs(two.h - one.h - (row + 12)) < 1e-6, `${one.h} → ${two.h}`);
    assert.ok(one.h >= ND.tableBand(tbl()) + 10 + row + 12 - 1e-9, `${one.h}`);
  });
  // 中の余白の倍率（padScale。図の大きさ size で大きくした表に仕組みが書く）: 字だけ大きくして余白をそのままにすると、
  // 行の高さの合計が箱の高さに足りず、表の下に 1 行分ほどの空きができた
  test('padScale を書かない表は今のまま（中の余白の style を足さない）', () => {
    assert.equal(ND.tableStyle(tbl()), null);
    assert.equal(ND.tableStyle(tbl({ padScale: 1 })), null);
    assert.equal(ND.tableStyle(box({ padScale: 1.5 })), null, '表のほかの箱には効かない');
  });
  test('padScale を書いた表は、帯の上下・行の上下と左右・行のあいだ・区切りの線を同じ比で（整数の px に切り捨て。中身が箱の倍率を超えない）', () => {
    const n = tbl({ size: 42, lineSize: 36, padScale: 1.5 }), st = ND.tableStyle(n);
    assert.equal(ND.tableBand(n), Math.round(42 * 1.25) + 18 * 2);
    assert.deepEqual(plain(st), {
      hdr: { padding: '0px 30px', gap: '18px' },
      lns: { gap: '18px', padding: '15px 12px 18px', '--sep-top': '-10px', '--sep-x': '18px' },
      row: { padding: '7px 18px', gap: '15px' },                    // 5 × 1.5 = 7.5 は 7
    });
  });
  test('padScale の表の見積もりは、行の上下の余白・行のあいだ・帯と行の入れ物の余白を同じ比で数える（字だけ大きくした表より、倍率の分だけ高い）', () => {
    const lines = [{ id: 'a', text: 'id' }, { id: 'b', text: '氏名' }, { id: 'c', text: '電話' }];
    const base = need(tbl({ size: 28, lineSize: 24, lines })), big = need(tbl({ size: 42, lineSize: 36, lines, padScale: 1.5 }));
    const fontOnly = need(tbl({ size: 42, lineSize: 36, lines }));
    assert.ok(Math.abs(big.h - base.h * 1.5) <= 4, `${base.h} × 1.5 と ${big.h}`);
    assert.ok(big.h - fontOnly.h >= 0.5 * (24 + 10 + 12 + 3 * 10 + 2 * 12) - 4, `余白の分 ${big.h - fontOnly.h}`);
  });
});

describe('B6 等幅（font: mono）', () => {
  test('等幅の英字は 0.6 字で見積もる（共有の textUnits は変えない）', () => {
    const base = { kind: 'box', x: 0, y: 0, w: 400, h: 120, label: '表', size: 30, sub: 'abcdefghij', subSize: 24 };
    assert.ok(Math.abs(need({ ...base, font: 'mono' }).w - need(base).w - 10 * 0.1 * 24) < 1e-6);
    assert.equal(META.textUnits('abcdefghij'), 5);
  });
});

describe('B7 右の字（aside）', () => {
  test('layout row の箱は、右の字の幅＋すき間 22px だけ広く見積もる', () => {
    const base = { kind: 'box', x: 0, y: 0, w: 600, h: 100, layout: 'row', label: '費用', size: 30 };
    const w0 = need(base).w, w1 = need({ ...base, aside: { id: 'n.note', text: '月 3 万円' } }).w;
    const asideW = META.textUnits('月 3 万円') * 24 + 24;
    assert.ok(Math.abs(w1 - w0 - (asideW + 22)) < 1e-6, `${w0} → ${w1}`);
  });
});

describe('B8 枠の上の札の色（tagTone）', () => {
  test('lime・light は行の札と同じ色。dark（既定）は今のまま。idle は白に灰', () => {
    assert.deepEqual(plain(ND.paintOf(box({ tag: '追加', tagTone: 'lime' }), LOOK.plain).tag.map(C)), ['accent', 'onAccent', 'ink'].map(C));
    assert.deepEqual(plain(ND.paintOf(box({ tag: '変更', tagTone: 'light' }), LOOK.active).tag.map(C)), ['white', 'ink', 'ink'].map(C));
    assert.deepEqual(plain(ND.paintOf(box({ tag: '追加', tagTone: 'lime' }), LOOK.idle).tag.map(C)), ['white', 'gray', 'gray'].map(C));
    const v = LOOK.plain;
    assert.deepEqual(plain(ND.paintOf(box({ tag: 'x', tagTone: 'dark' }), v).tag.map(C)), [v.tgF, v.tgT, v.tgL].map(C));
  });
});

describe('B9 角の丸み（radius）', () => {
  test('書いた丸みで角を描く', () => assert.match(ND.shapeOf(box({ radius: 24 })).d, /A24 24 /));
});

describe('B10 束（stack: true）', () => {
  test('手前の箱は束のずれ 2×14px を除いた大きさ。後ろに右下へ 14px ずつ 2 枚', () => {
    const s = ND.shapeOf(box({ stack: true, w: 228, h: 148 }));
    assert.match(s.d, /^M18.5 2.5H181.5A16 16 /, s.d); // 手前: 2.5〜197.5（228−28−2.5）
    assert.equal(s.backs.length, 2);
    assert.match(s.backs[0], /^M32.5 16.5H/);           // 14px 右下
    assert.match(s.backs[1], /^M46.5 30.5H/);           // 28px 右下
  });
  test('見積もりは幅と高さに 28px 足す', () => {
    const base = { kind: 'box', x: 0, y: 0, w: 300, h: 120, label: 'API', size: 30 };
    const a = need(base), b = need({ ...base, stack: true });
    assert.equal(b.w - a.w, 28);
    assert.equal(b.h - a.h, 28);
  });
  test('厚みの面は、いちばん後ろの白い箱から作る', () => {
    assert.equal(C(ND.paintOf(box({ stack: true, fill: 'ink' }), LOOK.plain).side), mix('white', 'shade', LIB.THEME.depth.side));
  });
});

describe('B11 solid の丸は厚みと影を付けない', () => {
  test('solid だけ厚みなし（ほかの丸は今どおり）', () => {
    assert.equal(ND.hasDepth(box({ shape: 'circle', solid: true })), false);
    assert.equal(ND.hasDepth(box({ shape: 'circle' })), true);
    assert.equal(ND.hasDepth(box({ kind: 'text' })), false);
  });
});

describe('中の行の字の色（親の箱の本当の字の色を受け継ぐ）', () => {
  // 状態を書かない行は、親の見た目の表の字の色（active なら onAccent）を受け継ぐ。塗った箱・表では、それが面の上の字の色と違う
  // （dark のテーマの表の active で、行の字が暗い面の上の暗い字になった）。受け継いだ色のときだけ、親の本当の字の色にする
  test('受け継いだ字の色（親の見た目の表の色と同じ）は、親の本当の字の色にする', () => {
    const host = { paint: { fg: 'white', lookFg: 'ink' } };
    assert.equal(C(ND.lineFg({ host }, { fg: LIB.mixColor('ink', 'ink', 0.5) })), C('white'));
  });
  test('行が自分の状態の色を持つとき（idle の灰など）と、色を変えない箱では、そのまま', () => {
    assert.equal(C(ND.lineFg({ host: { paint: { fg: 'white', lookFg: 'ink' } } }, { fg: 'gray' })), C('gray'));
    assert.equal(C(ND.lineFg({ host: { paint: { fg: 'ink' } } }, { fg: 'onAccent' })), C('onAccent'));
    assert.equal(C(ND.lineFg({}, { fg: 'ink' })), C('ink'));
  });
});
