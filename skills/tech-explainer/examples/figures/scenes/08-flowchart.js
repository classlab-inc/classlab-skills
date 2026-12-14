// 図の型 flowchart（フローチャート）の見本。LLM の利用量のアラートを Slack へ送り、失敗しても 3 回まで送る（3 回送って届かなければ Sentry に記録）。
// 型で並べて（figures）、決まった動き（reveal・trace）で出してたどる。判断の先は trace の choose で選ぶ（「いいえ」なら戻りの線を通る）。
// 型の外に自分で足した「担当者」を、型の出口（Sentry に記録）とつなぐ。型のデータの書き方は engine/figures/flowchart.js の先頭
// 表し方は元の tech（slidegen の flowchart）に合わせてある: 線の札は線の横の字、sub は箱の中の 2 行目、note は箱の外の灰の等幅の注記
// （箱の左。左の戻りの線が通る段は右）、処理の箱の幅はそろう。強調する箱は set（{ 'f.4': 'active' }）、補足の面は右に自分の card を置いてつなぐ
SCENES.push({
  no: 8,
  title: '通知は、失敗しても 3 回まで送る',
  mark: '3 回まで',
  subtitle: '型：フローチャート（flowchart）',
  figures: [{
    id: 'f', type: 'flowchart', area: [100, 270, 1050, 600],         // 型の置き場所（左。右に自分の箱を置く）
    nodes: [
      { label: 'アラート', type: 'start', note: 'usage > 80%' },       // note: 箱の外の注記（灰の等幅の字。元の絵の take_next_work）
      { label: 'Slack に送る', sub: '回数を 1 足す' },                   // sub: 箱の中の 2 行目
      { label: '失敗した？', type: 'decision', yes: 'はい' },
      { label: '3 回目？', type: 'decision' },
    ],
    exit: [{ from: 3, label: 'いいえ', box: '終わり', type: 'end' }, { from: 4, label: 'はい', box: 'Sentry に記録' }],
    loops: [{ from: 4, to: 2, label: 'いいえ' }],                    // 戻りの線は列の左を回す（出口は右）
  }],
  nodes: [
    // 型の外に自分で足す箱（型の出口「Sentry に記録」とつなぐ）
    { id: 'dev', kind: 'person', state: 'plain', x: 1240, y: 759, w: 340, h: 100, layout: 'row', label: '担当者', sub: 'あとで原因を見る', hidden: true },
  ],
  edges: [{ id: 'toDev', from: 'f.4.exit', to: 'dev', hidden: true }],
  steps: [
    {
      caption: 'Slack への通知は、失敗しても 3 回まで送ります。',
      motion: [{ do: 'reveal', on: 'f', at: 0.3 }],
    },
    {
      caption: '失敗して 3 回目でなければ、もう一度送ります。',
      motion: [{ do: 'trace', on: 'f', at: 0.2, choose: { 'f.4': 'f.2' } }],
    },
    {
      caption: '送れたら、そこで終わりです。',
      set: { 'f.3-4': 'plain', 'f.4-2': 'plain' },                     // 前のたどりの光った線を戻す（通った線は光ったまま残るため）
      motion: [{ do: 'trace', on: 'f', at: 0.2, from: 'f.2', choose: { 'f.3': 'f.3.exit' } }],
    },
    {
      caption: '3 回送っても届かなければ、Sentry に記録します。',
      set: { 'f.3-exit': 'plain', 'f.3.exit': 'plain' },
      motion: [{ do: 'trace', on: 'f', at: 0.2, from: 'f.2' }],
    },
    {
      caption: '記録を見て、担当者があとで原因を直します。',
      set: { toDev: 'plain' },
      motion: [{ do: 'pop', on: 'dev', at: 0.3 }, { do: 'grow', on: 'toDev', at: 0.6, dur: 0.6 }, { do: 'ripple', on: 'dev', at: 1.2 }],
    },
  ],
});
