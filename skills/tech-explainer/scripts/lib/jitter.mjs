// same-frame の「ラスタの揺れ」の見分け。同じ時刻を 2 回撮って画素が違うとき、どれかの段に収まれば揺れ（失敗にしない）。
// 1 段目: 差 2/255 以下・画素の 0.05% 以下（拡大縮小の途中のコマで、Chrome が前のコマの縮尺を引き継いで縁の 1〜2 段がずれる）。
// 2 段目: 差 1/255 だけ・画素の 0.5% 以下（半透明の大きな面が出る途中の合成の揺れ。スイムレーンのデータの帯で 1199 画素・0.058%。
//         1/255 は目で見分けられない。それより濃い・広い差は今どおり「一致しない」）
export const JITTER = [{ maxDiff: 2, maxRatio: 0.0005 }, { maxDiff: 1, maxRatio: 0.005 }];
export const isJitter = d => JITTER.some(j => d.max <= j.maxDiff && d.count / d.total <= j.maxRatio);
export const jitterText = () => JITTER.map(j => `差 ${j.maxDiff}/255 以下・${+(j.maxRatio * 100).toFixed(2)}% 以下の画素`).join('、または ');
