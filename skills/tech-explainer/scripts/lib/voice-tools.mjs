// 声を作るのに要る道具（ffmpeg・ffprobe）を探し、合成の前に動くかを確かめる部品（voice.mjs とテストが同じ探し方を使う）。
// なぜ確かめるか: 道具が無いと、合成（課金）の後に末尾の無音を詰める所で落ち、払った声がどこにも残らない。ffprobe が無いと、
// 前に作った正しい声の長さを読めず「壊れている。消して」と誤って言う（2026-12-09 のレビュー voice-security-5）
import { existsSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { execFileSync } from 'node:child_process';

// Homebrew の置き場所を PATH より先に見る（GUI から起動したときなど、PATH に Homebrew が入っていないことがある）
const FIXED_DIRS = ['/opt/homebrew/bin', '/usr/local/bin'];
// 場所を直に指す環境変数（ffmpeg → TE_FFMPEG）。別の場所に入れた道具や、テストで「無い」を作るときに使う
export const toolEnvName = name => `TE_${name.toUpperCase().replace(/[^A-Z0-9]/g, '_')}`;

// 道具の場所。TE_<名前> → /opt/homebrew/bin・/usr/local/bin → PATH の順。どこにも無ければ null
export function locateTool(name, env = process.env) {
  const given = env[toolEnvName(name)];
  if (given) return given;
  const dirs = [...FIXED_DIRS, ...String(env.PATH || '').split(delimiter).filter(Boolean)];
  return dirs.map(d => join(d, name)).find(existsSync) ?? null;
}

// 見つからない・起動できない道具を、入れ方つきの文で返す（無ければ []）。-version を 1 回動かして確かめる
export function toolProblems(names, env = process.env) {
  return names.flatMap(name => {
    const path = locateTool(name, env);
    const hint = `入れるか、場所を ${toolEnvName(name)} に入れる`;
    if (!path) return [`${name} が見つからない（/opt/homebrew/bin・/usr/local/bin・PATH を探した）。${hint}`];
    try {
      execFileSync(path, ['-version'], { stdio: 'ignore' });
      return [];
    } catch (e) {
      return [`${name} を起動できない（${path}: ${e.code || String(e.message).split('\n')[0]}）。${hint}`];
    }
  });
}
