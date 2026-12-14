// doctor（scripts/doctor.mjs）の判定の部品。ブラウザを使わない部分だけを置く（テストは tests/scripts/doctor.test.mjs）。
// 判定は 3 段: ok（同じに出る）・note（注意。動画は作れるが、気にしておくこと）・ng（このままでは同じに出ない・動かない）
import { execFileSync } from 'node:child_process';

export const MIN_NODE_MAJOR = 22;     // tests の入口（node --test <フォルダ>）が Node 22 の動き。作った人の Mac は 22
// 画素の比べ方: 色の差（R・G・B の差の大きい方）が PIXEL_TOL より大きい画素を「違う」と数え、その割合が MAX_DIFF_RATIO 以下なら「ほぼ同じ」。
// 同じ Mac・同じ Chrome では 144 枚が 1 バイトも違わない（2026-12-14 に 2 回撮って確かめた）。版の違う Chrome や macOS では字の縁の濃さが
// 少し変わるので、少しの差は許す。測った値（2026-12-14、基準は Chrome 159）: Chrome 147・156 で撮ると 4 枚とも 0.01% 以下、
// 字体を替える（ヒラギノ → PingFang SC）と 3.4〜4.0%（DOM の問題も 100 件）。0.5% はその間（版の違いの約 50 倍・字体の違いの約 1/7）
export const PIXEL_TOL = 24;
export const MAX_DIFF_RATIO = 0.005;

const pct = r => `${(r * 100).toFixed(2)}%`;

export function checkNode(version = process.version) {
  const major = Number(String(version).replace(/^v/, '').split('.')[0]);
  return major >= MIN_NODE_MAJOR
    ? { ok: true, text: version }
    : { ok: false, text: `${version}（${MIN_NODE_MAJOR} 以上が要る。テストの入口が Node ${MIN_NODE_MAJOR} の動きを使う）` };
}

// a・b: { width, height, data }（RGB の 3 バイトずつ）。box は違う画素を囲む範囲
export function comparePixels(a, b, { tol = PIXEL_TOL } = {}) {
  if (a.width !== b.width || a.height !== b.height) return { sizeMismatch: true, a: `${a.width}×${a.height}`, b: `${b.width}×${b.height}` };
  const total = a.width * a.height;
  let differing = 0, max = 0, x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  for (let p = 0; p < total; p++) {
    const i = p * 3;
    const d = Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]), Math.abs(a.data[i + 2] - b.data[i + 2]));
    if (d > max) max = d;
    if (d <= tol) continue;
    differing++;
    const x = p % a.width, y = (p - x) / a.width;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return { total, differing, max, ratio: differing / total, box: differing ? { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 } : null };
}

export function pixelVerdict(d, { maxRatio = MAX_DIFF_RATIO } = {}) {
  if (d.sizeMismatch) return { level: 'different', text: `大きさが違う（基準 ${d.b}・この環境 ${d.a}）` };
  if (d.differing === 0) return { level: 'same', text: d.max ? `ほぼ同じ（色の差 ${d.max}/255 以下だけ）` : '画素まで同じ' };
  const where = `x ${d.box.x}・y ${d.box.y} から 幅 ${d.box.w}・高さ ${d.box.h}`;
  if (d.ratio <= maxRatio) return { level: 'close', text: `ほぼ同じ（違う画素 ${pct(d.ratio)}。${where}）` };
  return { level: 'different', text: `違う（違う画素 ${pct(d.ratio)}・色の差 最大 ${d.max}/255。${where}）` };
}

export function fontVerdict(expected, actual) {
  const missing = expected.filter(f => !actual.includes(f));
  const extra = actual.filter(f => !expected.includes(f));
  if (!missing.length && !extra.length) return { ok: true, text: actual.join('・') };
  return {
    ok: false,
    text: `基準と違う字体で描いている（基準 ${expected.join('・')}／この環境 ${actual.join('・') || 'なし'}` +
      `${missing.length ? `。無い: ${missing.join('・')}` : ''}${extra.length ? `。代わりに: ${extra.join('・')}` : ''}）。` +
      '字の形と幅が変わり、箱の大きさや折り返しも変わる。macOS のヒラギノ角ゴシック（Hiragino Sans）がある Mac で作る',
  };
}

const chromeMajor = v => Number((String(v).match(/Chrome\/(\d+)/) || [])[1]);
export function chromeNote(baseVersion, version) {
  const a = chromeMajor(baseVersion), b = chromeMajor(version);
  return a && b && a !== b ? `基準は Chrome ${a} で撮った。この環境は Chrome ${b}（版が違うと字の縁などが少し変わることがある）` : '';
}

// check.mjs の終了コードと出力から、DOM の問題が無いか
export function domResult(status, stdout) {
  if (status === 0 && /DOM の問題: なし/.test(stdout)) return { ok: true, text: 'DOM の問題 0 件' };
  const line = String(stdout).split('\n').find(l => /DOM の問題 \d+ 件/.test(l));
  return { ok: false, text: line ? line.trim().replace(/:$/, '') : `check.mjs が終了コード ${status} で終わった` };
}

// 声 1 つの判定。値（voiceId・鍵）は出さない。status は ElevenLabs の GET /v1/voices/<id> の HTTP の状態（確かめなければ null）、
// detail は失敗のときの応答の detail.status（invalid_api_key・missing_permissions など）。
// 401 のうち鍵が無効なとき（invalid_api_key）だけ NG。権限の足りない鍵（合成だけ許した鍵など）と 404（Voice Library の声をまだ自分のライブラリに
// 足していない）は、合成はできることがあるので注意にとどめる（初めて使う人を誤って止めない）
export function voiceVerdict(name, { source, isSameAsBundled, status, category, detail }) {
  const from = source === 'bundled' ? '同梱の声' : isSameAsBundled ? '手元の設定（同梱と同じ声）' : '手元の設定（同梱と違う声。ほかの人とは違う声になる）';
  if (status == null) return { level: 'note', text: `${name}: ${from}・ElevenLabs には問い合わせていない` };
  if (status === 401 && detail === 'invalid_api_key') return { level: 'ng', text: `${name}: ${from}・鍵が無効（401）。鍵を確かめる（キーチェーンの鍵を消すには security delete-generic-password -s classlab-skills -a ELEVENLABS_API_KEY）` };
  if (status === 401) return { level: 'note', text: `${name}: ${from}・この鍵には声の情報を読む権限が無い（401 ${detail || ''}）。合成はできることがある。voice.mjs で 1 行作って確かめる` };
  if (status === 404) return { level: 'note', text: `${name}: ${from}・この鍵のアカウントから声が見えない（404）。Voice Library の声は有料のプランで使える。voice.mjs で 1 行作って確かめる` };
  if (status !== 200) return { level: 'ng', text: `${name}: ${from}・ElevenLabs が ${status} を返した` };
  const level = source === 'user' && !isSameAsBundled ? 'note' : 'ok';
  return { level, text: `${name}: ${from}・category ${category}` };
}

// PNG を ffmpeg で RGB の並びにする（追加の道具を入れずに済むように、声で使う ffmpeg を使う）
export function decodeRgb(file, { ffmpeg, ffprobe }) {
  const [width, height] = execFileSync(ffprobe, ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0:s=x', file], { encoding: 'utf8' })
    .trim().split('x').map(Number);
  const data = execFileSync(ffmpeg, ['-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: width * height * 3 + 1024 });
  if (data.length !== width * height * 3) throw new Error(`${file} を画素にできない（${data.length} バイト）`);
  return { width, height, data };
}

// 判定の一覧（{ level }）から、終わりの 1 行と終了コード
export function summarize(results) {
  const ng = results.filter(r => r.level === 'ng').length;
  const notes = results.filter(r => r.level === 'note').length;
  return ng
    ? { code: 1, text: `${ng} 件の問題があります（作った人と同じに出ない・動かない）` }
    : { code: 0, text: `作った人と同じに出ます${notes ? `（注意 ${notes} 件）` : ''}` };
}
