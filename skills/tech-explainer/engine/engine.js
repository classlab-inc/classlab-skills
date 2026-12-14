/* =====================================================================================
 * tech-explainer 動く解説動画エンジン v2（engine.js）── 場面ファイルの書き方（API）
 * =====================================================================================
 * 見本は examples/demo/scenes/01-motion.js（v2 の動きの部品を全部使う）と examples/rag/*.js（状態・バッジ・帯・行の出し消し）。
 * 場面の中身を変えるときは作品のフォルダの scenes/ だけを直す。engine/ は触らない。
 * 色の指定（#rrggbb・rgb()・color: など）と絵文字は書かない（build がエラーにする。色はテーマと状態から engine が決める）。
 * ノード・線・行の id には color・fill・stroke・background の語を使ってもよい（build の色の検査は id を外して見る）。
 *
 * ■ 作品のフォルダ（1 本の動画 = 1 フォルダ）
 *   <作品>/explainer.json   { "name": "RAG の 4 段階｜社内勉強会", "theme": "tech", "total": 8 }
 *       name: 左上の番組名（と HTML の題）。theme: スキルの themes/<名前>.json（tech・podcast・dark）。total: 右上の「N / total」の total
 *       depth: false（任意。その作品だけ疑似 3D を消す。v1 と同じ平らな見た目）か { size: 12 } など（テーマの depth を上書き）
 *   <作品>/scenes/NN-*.js  1 ファイル 1 場面。出力（HTML・静止画・mp4）も作品のフォルダに出る
 * ■ テーマ（themes/<名前>.json。色は役で持つ）
 *   colors: ink（字・枠・線）・gray（未実行 idle）・accent（強調。active の塗り・マーカー・伸びる線）・white（箱の塗り）・bg（地）・
 *           warn（警告。棒の負の値・problem の矢印）・onAccent（強調の塗りの上の字）・done（完了の枠・線・棒）・shade（厚みと影を寄せる色）
 *   depth: { on, size, side, shadow }（疑似 3D。箱の右下に厚みの面と影を付ける。idle・next の箱は平らな点線の枠、active・done・problem で
 *          立体の積み木になる（動き出したものが立ち上がる）。小さい箱は厚みを短辺の 15% までにする。カメラは動かさない）
 *   markOpacity（マーカーの濃さ）・font・mono（数の書体）
 *   tech＝白地に濃紺・青灰・空色／podcast＝白地にチャコール・グレー・ライム（平ら）／dark＝暗い地にシアン（強調）・緑（完了）・橙（警告）
 *
 * ■ 流れ（スキルの scripts/ を作品のフォルダで呼ぶ。1 場面だけを作る担当は --scene を使う）
 *   node <skill>/scripts/build.mjs <作品> --scene 03       # → <作品>/captures/scene-03.html（静的な検証つき）
 *   node <skill>/scripts/check.mjs <作品>/captures/scene-03.html   # 各ステップの終わりを撮る＋DOM の検査（→ captures/check-scene-03/）
 *   node <skill>/scripts/same-frame.mjs <作品>/captures/scene-03.html   # 同じ時刻を 2 回撮って一致するか（動きが時刻だけで決まるか）
 *   node <skill>/scripts/render.mjs <作品>/captures/scene-03.html [--audio voice.wav]   # → captures/scene-03.mp4（--audio で声を重ねる）
 *   --scene を付けない build は全場面を <作品>/explainer.html に出す。<作品> を省くと今いるフォルダ。--theme dark でテーマだけ替えて見比べられる
 *
 * ■ 1 ファイル 1 場面。ファイル名の先頭の数字（00・01…・99）が場面の番号（?scene=3 や --scene 03 で使う）
 *   SCENES.push({
 *     no: 1,                       // 右上の「N / total」。冒頭・最後のカードは 0（数字を出さない）
 *     title: 'ヤマモトさんの『三重苦』',  // 見出し（64px・左揃え。『「（ で始まるときは、括弧の左の空きを詰めて左端をそろえる）
 *     mark: '三重苦',              // 見出しの中で強調の色のマーカーを引く語（最初の 1 か所）
 *     subtitle: 'AIに何か作ってもらうと、こうなる',
 *     layout: 'stage',             // 'stage'（既定）か 'card'（ヘッダー・見出し・字幕・進み具合を出さない。caption: '' と dur を書く）
 *     chapter: { title, bridge },  // 章の扉（任意。stage の場面だけ）。この場面の前に扉を 1 枚出す（下の ■ 章の扉）
 *     figures: [...],              // 図の型（任意。tree・gitgraph・erd など。下の ■ 図の型）。nodes・edges と一緒に書ける
 *     nodes: [...], edges: [...], steps: [...],
 *   });
 *   ファイルの中で const を宣言してよい（場面ごとに関数で包んで読み込むので、ほかの場面とはぶつからない）
 *
 * ■ 座標（論理座標 1920×1080。窓に合わせて縮尺される）
 *   ヘッダー y 0〜90／見出し y 100〜230／ステージ x 80〜1840・y 250〜880／字幕 y 900〜990／進み具合 y 1010〜1050
 *   ノードの x, y は左上。w, h は幅と高さ。ステージの外に出ると build がエラーにする（card は x 40〜1880・y 40〜1040）
 *   下の帯（band）を使う場面は、帯の場所 y 798〜874 を空けておく。状態バッジは見出しの行の右端（y 116〜174）に出るので、
 *   見出しは 1300px（全角 18 字）くらいまでにする。ステージの中の字は 24px 以上（size・subSize・lineSize が 24 未満だと注意）
 *   疑似 3D のテーマでは箱の右下に厚み（size px、tech は 8）が出るので、箱と箱のあいだは厚みを含めて 24px 以上（座標では 32px 以上）空ける
 *
 * ■ nodes: { id, kind, x, y, w, h, label, sub, icon, ... }
 *   共通: id（場面の中で一意）・label（太字。\n で改行。自動では折り返さない）・sub（小さい字。24px）・icon（下の一覧）
 *         iconSize（px）・size（label の字の大きさ px）・subSize・mark（label の中でマーカーを引く語。状態に従う:
 *         idle では出さない／強調の塗りの上では下線／ほかは強調の色のマーカー）
 *         hidden: true（最初は出さない。set で 'show' か状態を入れる・pop・grow・type で出る）
 *         static: true（状態の色に従わず、いつも普通の見た目。text と logo は既定で static）
 *         layout: 'row'（アイコンを左、文字を右に置く横長の箱。box・card・person・ai・note・bubble で使える）
 *           row のときだけ: align: 'center'（中身を真ん中にそろえる。既定は左寄せ）・iconSide: 'right'（アイコンを右端に置く。番号の丸は左のまま）
 *         lines: [{ id, text, tag, tagTone, hidden, value, digits }]（箱の中の行。id は場面の中で一意。set・badges・motion で行だけを指せる）
 *         lineSize（lines の字の大きさ px。既定 24。行の頭の札も同じ大きさになる）
 *         tag（枠の上の線に乗る札）の位置: tagPos: 'left'（既定）| 'center' | 'right'・tagDx（px。右へずらす。負なら左へ）
 *         value・digits（数の入れ物。label・sub・行の text に {v} と書くと、そこに value を digits 桁で出す。count で数が増える）
 *   kind:
 *     box      角丸の箱（アイコン＋文字）。shape: 'circle'（丸。w×h の楕円）| 'diamond'（ひし形）| 'cylinder'（円柱＝データベース）で形を変える
 *              （厚みが付き、線は形の縁につながる。字は形の内側の四角に収める）。thick: true で太い輪郭（BPMN の終了のイベントなど）。
 *              solid: true で輪郭の色で塗りつぶす（字は置かない。UML の状態遷移図の開始の黒丸）
 *     person   人のピクトグラム（顔なし）＋文字。頼む人はこれ
 *     ai       AI（強調の面に線）＋文字
 *     card     番号つきのカード。num: 1 で左上に丸の数字
 *     note     付箋（右下が折れた四角）
 *     doc      書類（右上が折れた紙）。label が見出し、lines が中身の行（reorder で行の順番を入れ替えられる）
 *     file     ファイル（小さめのアイコン＋ファイル名）
 *     bubble   吹き出し。tail: 'left' | 'right' | 'bottom' | 'top'（既定 'left'）。しっぽは箱の外に 24px 出る
 *     panel    たとえ話の枠・入れ物。tag（既定「たとえるなら」）が上の線に乗り、label が題、lines に中身を書く
 *              中に置いたノードは枠の上に描かれる（枠に完全に入っていれば重なりとみなさない。move で中へ入れる先にも使う）
 *     frame    範囲の枠（「ここだけ」・地図の枠など）。塗らない。label が上の線に乗るタグになる。problem では右上に ✕ の丸が出る
 *              （同じ frame に icon: 'xcircle' だけのバッジを付けている場面では、二重にならないように枠の ✕ は出さない）
 *     text     字だけ（枠なし）。size・weight（600/800）・align（'left' | 'center' | 'right'）
 *     icon     アイコンだけ（枠なし）＋下に label。problem の ✕ は絵の右上に出る
 *     logo     番組ロゴの 3 本の縦棒（w×h いっぱいに描く）
 *     arrow    起点から伸びる矢印（原点からのベクトルなど）。x・y・w・h は書かない（端点から決まる）
 *              { id: 'vq', kind: 'arrow', from: 'o', to: 'pk' }   // from・to はノードの id（その真ん中）か [x, y]
 *              toGap（px。先を止める手前の長さ。ノードを指すときの既定は点の半径＋4）・fromGap・width（線の太さ。既定 6）
 *              grow で起点から伸び、move（to・toId。dx・dy も足せる）で先が振れて別の点を指す（角度と長さで補間）。
 *              起点は動かない（from のノードを move しても矢印の根元はそのまま。線 edges とは違う）
 *     arc      角度の弧（2 本の矢印の向きの差）。x・y・w・h は書かない
 *              { id: 'ang', kind: 'arc', between: ['vq', 'vc'], r: 110, label: 'θ' }   // 2 本の矢印のあいだ（矢印が振れると弧も追う）
 *              { id: 'ang', kind: 'arc', center: [400, 760], r: 110, a0: 37, a1: 102 } // 中心と 2 つの角度（度。右が 0、反時計回り）
 *              grow で a0 から a1 へ開く（短いほうの向き）。active では内側を薄く塗る
 *     bar      一覧の 1 行（左に label、真ん中に棒、右に数）。値は -1〜1（min・max で変えられる。0 の位置は自動）
 *              { id: 'b1', kind: 'bar', x: 1180, y: 300, w: 640, h: 56, label: '通知を出す', value: 0.99, digits: 2 }
 *              正は右へ（active は強調の色・done は完了の色）、負は左へ警告の色。labelW（label の幅 px。既定は w の 36%）
 *              grow で棒が伸び、数も 0 から数える（grow する行は、伸びる前は点線の空き枠）。count で値を変えると棒も追う
 *     span     帯（始まりと終わりがある棒。第 3 回）。横長（w ≥ h）は左から右へ、縦長は上から下へ grow で伸びる（grow を書かなければ最初から全部）
 *              { id: 's1', kind: 'span', x: 400, y: 500, w: 600, h: 20, fill: 'accent', label: '8時間 停止' }
 *              fill（既定 accent。nodes.js の FILLS。warnTint は淡い警告の帯）・label（帯の中の真ん中。伸びきる直前に出る）・size・radius・
 *              dotted: true（塗らずに真ん中の点線。目盛りの区切りなど）。厚みは付けない。状態で塗りを変えない（idle は白に寄せて点線の縁、active は縁と光）
 *   lines の tag は行の頭の小さなカプセル。tagTone: 'lime'（強調の色。効く など）| 'dark'（既定）| 'light'（ずれる など）。
 *     行か親の箱が idle のあいだは、どの tone もグレーの縁・グレーの字になる
 *   ✓ の出し方: done の ✓ は label の左の外にぶら下げて描く（done になっても字は動かない。複数行の label でも全行の頭がそろう）。
 *     layout: 'row' の箱と、done になる doc・panel は、アイコンと label のあいだに ✓ の場所を最初から空けておく。行は、その箱の中に
 *     done になる行が 1 つでもあれば、全部の行の頭に ✓ の場所を空けておく
 *   icon の一覧（絵は engine/icons.js）: person people run ai doc file lock search scissors check xcircle house roof pillars
 *     foundation note bubble chat question pause stamp helmet kitchen wallpaper memo brush folder plan terminal pencil
 *     invoice（見積書） schedule（工程表） eye para（段落） branch（分かれ道） blocks（部品） clock arrow
 *     database server cloud queue browser phone gear api（構成図の部品）
 *   state: 'plain' などで最初の状態を書ける（ノードと線。省くと idle）
 *   第 2 回の箱の部品（書いたときだけ効く。描き方は nodes.js、一覧は engine/figures/README.md）: fill（面の塗り）・tone（輪郭や字の色）・
 *     ring（丸の輪）・shape: 'flag'（旗）・kind: 'table'（表）・font: 'mono'・aside: { id, text }（右に寄せた字。行と同じに名前で出し入れ）・
 *     tagTone（枠の札の色）・radius（角の丸み）・stack: true（束）
 *   第 3 回の箱の部品: translucent: true（shape: 'circle' の箱を半透明に。ベン図の円。厚みなし・plain は縁なし。重なってよい）・
 *     overlap: true（重なってよい印。目盛りの区切りの点線など）。どちらも check・build の重なり・余白・線の横切りの検査から外す（inspect.js の free）。
 *     shape: 'trapezoid'（上が狭い台形。ピラミッド）| 'trapezoid-down'（下が狭い台形。ファネル。片側のずれは高さ×0.5、角は 8px 丸め、字は斜めを除いた四角に収める）・
 *     fill: 'warnTint'（淡い警告の塗り）| 'accentDeep'（accent を ink へ寄せた濃い水色。字は白）・shape: 'open'（左右が開いた長方形＝DFD の保管所。
 *     上下 2 本の線と左の仕切り。head: 'D1' で仕切りの左の字。厚みなし）。どれも書いたときだけ効く（一覧と確かめのテストは engine/figures/README.md の「第 3 回で足した部品」）
 *   字の大きさの部品（図の大きさ size で仕組みが書く。自分でも書ける。書いたときだけ効く）: tagSize（枠の札の字 px。高さ・出っ張りも同じ比）・
 *     aside: { id, text, size }（右の字の大きさ px。既定 24）・padScale（kind: 'table' の中の余白〈帯・行・行のあいだ・区切り〉の倍率。既定 1）
 *
 * ■ edges: { id, from, to, via, fromSide, toSide, fromShift, toShift, fromGap, toGap, label, arrow, hidden, draw, dotted, state,
 *            tone, weight, labelPos, labelSeg, fromEnd, toEnd, curve, font, headTone }
 *   from / to はノードの id（move でノードが動くと、線もついて行く）。via: [[x, y], ...] は折れ線の中継点
 *   fromSide / toSide: 'l' | 'r' | 't' | 'b'（省くと向きから自動。左右に向かい合う箱で高さが重なっていれば水平に引く）| 'c'（箱の真ん中）
 *   fromShift / toShift: 辺に沿って端点をずらす px。arrow: 'end'（既定）| 'none' | 'both'（両端に矢印）
 *   dotted: true でどの状態でもずっと点線（BPMN のメッセージフロー・任意のつながり。伸びる動きも点線のまま）
 *   via があって fromShift / toShift を書かないときは、端点を via の最初・最後の点の高さ（上下の辺なら x）に自動でそろえる
 *   fromGap / toGap: 線の端と箱のすき間 px（既定 10）。吹き出しのしっぽの側につなぐと、自動でしっぽの先から 10px 手前で止まる
 *   label: いつも線の真ん中に乗る小さな札（線はその後ろを通る）。step ごとに出し消ししたい文字は badges を使う
 *   draw: false にすると、active になったときの「線が伸びる」動き（0.5 秒）をしない。hidden の線を active にすると、
 *     跡（点線）を出さずに伸びて出る
 *   第 2 回の線の部品（書いたときだけ効く。edges.js・lib.js）: tone（色を固定。active は外に光）・weight: 'thin' | 'lane'（管。arrow: 'none' と）・
 *     labelPos: 'above' | 'below' | 'left' | 'right'（線の横の枠の無い字）・labelSeg（札を置く区間）・fromEnd / toEnd: 'one' | 'many'（端の記号）・
 *     curve（弧のふくらみ px）・font: 'mono'（札の字）・headTone（最初の区間〈始まりから最初の via まで〉の色。tone か lane と via と一緒に）。
 *     tone・headTone の色は gray・accent・ink・warn と muted（ink を白に寄せた灰）。線の横の札の字は 24px（線に乗る丸札は 21px）
 *   labelSize: 札の字の大きさ px（図の大きさ size で仕組みが書く。札の高さと、横の札の線からの離れも同じ比で大きくなる）
 *
 * ■ steps: [{ caption, dur, set, motion, badges, status, band, label, delay }]（1 場面 5〜8 ステップ、20〜40 秒）
 *   caption: 下の説明。\n で 2 行まで。1 行は全角 34 字まで（半角は 0.5 字）。字幕はステップの頭で入れ替わる（手本と同じ）
 *   dur: 秒。省くと「字幕の長さ（1 秒に 7 字＋1.5 秒、最短 3 秒）」と「motion の最後の終わり＋1 秒」の長いほう
 *   set: { id: 状態 }。ノード・線・行の状態は「積み上げ」で、書かなかったものは前のステップのまま
 *     状態は '+' で重ねられる: 'done+dim'（done にして ✓ を付けてから背景に引く）・'show+dim' など（左から順に当てる）
 *   motion: [{ do, on, at, dur, ease, ... }]。そのステップの中で、開始の時刻 at（ステップの頭からの秒。既定 0）と長さ dur（秒）を持つ動きを
 *     並べる。ease: 'inOut'（既定。ゆっくり始まり、ゆっくり止まる）| 'out' | 'in' | 'back'（少し行き過ぎて戻る。pop の既定）。等速は無い。
 *     動いた結果（場所・値・順番・伸び・打った字）は次のステップへ積み上がる。全部が時刻だけで決まる（どの時刻へ飛んでも、コマ送りで撮っても同じ姿）。
 *     build がエラーにすること: 同じ対象の同じ動き（場所・値・伸び・字・順番）を時刻で重ねる（後の at を前の終わり以降にする）／
 *     動きの終わり（at＋dur）がステップの長さを超える（ステップの dur を省けば自動で延びる）／at・dur が数でない。動きの部品:
 *     move     ノードを動かす（データが流れる・まとまる）。to: { x, y }（左上の行き先）| toId: 'slot'（そのノードの真ん中へ。dx・dy でずらす）|
 *              dx・dy だけ（今の場所から相対）。scale（大きさの倍率。例 0.7）・curve（px。進む向きの左手へふくらむ弧。負なら右手）。既定 0.8 秒
 *              { do: 'move', on: 'c1', toId: 'slot1', at: 0.2, dur: 0.9, scale: 0.8 }
 *              矢印に使うと先が振れる: { do: 'move', on: 'vc', toId: 'pd' }。線と、そのノードのバッジはついて行く（panel・frame の中身はついて行かない）
 *     pop      拡大＋フェードで出る（作られる。既定 0.5 秒・ease back）。out: true で縮んで消える。ノードと行に使える。
 *              lead: true で、同じステップの delay がもっと遅くても pop の時刻に出す（書かないと delay の時刻まで出ない。型の reveal は自動で付く）
 *              { do: 'pop', on: 'v1', at: 0.3 }   // 最初の動きが pop のものは、hidden を書かなくても最初は出ない
 *     grow     伸びる（arrow・arc・bar・線）。to（0〜1。既定 1。0 で縮める）。線に使うと、その時刻から dur 秒で active の線が伸びる
 *              （set でその線に別の状態を書いたステップでは active にしない）
 *              { do: 'grow', on: 'vq', dur: 0.9 }   { do: 'grow', on: 'e1', at: 0.4 }
 *     count    数が増える（計算の結果）。{v} を持つノード・行と bar に使える（frame・logo は不可）。to（行き先の数。bar は min〜max の中）。
 *              桁は digits か、value・to の小数の桁。数の幅はいちばん広い数の分を最初から取っておく（数が変わっても字は動かない）
 *              { do: 'count', on: 'cosv', to: 0.99, at: 0.8 }
 *     reorder  doc（・panel）の行を新しい順へ縦に動かす（順位が変わる）。order: 行の id を全部、新しい順に
 *              { do: 'reorder', on: 'rank', order: ['r7', 'r1', 'r2'] }
 *              on を書かずに order: [ノードの id…] と書くと、それらのノード（bar の行など）の縦の場所を上から順に入れ替える
 *     ripple   ノード・行から同心円が広がって消える（注目・一致）。rings（既定 2。0.25 秒ずつずれる）・size（広がる px。既定 70）。既定 1 秒・ease out
 *              { do: 'ripple', on: 'pk', at: 0.2 }
 *     type     字が 1 字ずつ出る（AI の答えの生成）。ノードの label か行の text。cps（1 秒の字数。既定 16）。dur を省くと字数 ÷ cps
 *              { do: 'type', on: 'ans', at: 0.6, cps: 14 }   // type するノード・行の字は、打つまで出ない（枠は出る）
 *     packet   線の上を小さな札が始点から終点へ進む（データが運ばれる）。text・icon・tone（既定 'lime'）・reverse: true（終点から始点へ）・
 *              size（字の大きさ px。既定 24。高さも同じ比。図の大きさ size で大きくした図の trace が付ける）。
 *              labelFade: true で、線の丸札（label）の手前で消えて札の先からまた出る（札の字を隠さない。型の trace が付ける。書かない札は消えない）
 *              { do: 'packet', on: 'e1', text: 'ベクトル', dur: 1.2 }
 *   badges: [{ on, text, tone, icon, pos, at, dx, dy, until }]。バッジはそのステップだけ出る
 *     （on・text・pos・tone・icon が同じものが次のステップにもあれば、消えずに残る）
 *     until: ステップ番号（1 始まり）か 'end'。そのステップまで出し続ける（毎回書かなくてよい。途中で同じバッジを書いてもよい）
 *     on: ノード・線・行の id（move で動いたノードにもついて行く）。tone: 'dark'（既定）| 'lime'（強調）| 'light'（白に縁）
 *     pos（ノード）: 'top'（既定）| 'bottom' | 'left' | 'right' | 'tr' | 'tl' | 'br' | 'bl' | 'center'
 *       | 'right-in'（箱の中の右端・縦の真ん中に右揃え）| 'left-in'（箱の中の左端・縦の真ん中）（problem の箱は右上に ✕ が出るので tr は避ける）
 *     pos（線）: 'above'（横向きの線の既定）| 'right'（縦向きの線の既定）| 'below' | 'left' | 'on'。at: 線の上の位置 0〜1（既定 0.5）
 *     pos（行）: 'right'（既定）| 'left' | 'top' | 'on'（行の真ん中。消した行の跡に「消えた」を出すときなど）
 *     icon: アイコンの名前（字の前に出る。text を省くと丸いアイコンだけのバッジ）。dx, dy: px で微調整
 *   status: { text, tone, icon }。見出しの行の右端の状態バッジ（algomaster の FRONTIER）。null で消す。書かなければ前のまま
 *   band: { text, mark }。ステージの下の帯（mark の部分は強調の色のカプセル）。null で消す。書かなければ前のまま
 *   label: { id: '新しい label' | { text, size, mark } }。そのステップからノードの label を差し替える（積み上げ。元に戻すときは元の文字を書く）。
 *     差し替えは 0.25 秒の前半で前の字が消え、後半で次の字が出る（重ならない）。箱の中の場所は、いちばん大きい字の分を最初から取っておく
 *   delay: { id: 秒 }。そのステップの中で、そのノード・線・行の状態の切り替えを遅らせて順に出す（stagger。例 { bA: 0, bB: 0.3, bC: 0.6 }）。
 *     ノードの delay は、その中の行と、そのノードに付くバッジにも効く。delay＋0.6 秒がステップの長さに収まるようにする
 *   最初のステップは set を空にして全部 idle（見出しと配置だけを見せる）
 *
 * ■ 状態（set に書く値）。色の変化は 0.25 秒でなめらかに変わる
 *   'idle'    未実行。グレーの点線の枠、字もアイコンもグレー（最初は全部これ。疑似 3D でも平ら）
 *   'next'    次に動く。点線の枠（平ら）
 *   'active'  処理中・今ここ。強調の色の塗り＋太い枠、軽い光彩（panel と frame は塗らず、強調の色の太い枠）。矢印・弧・棒は強調の色
 *   'done'    完了。実線の枠（テーマの done の色）、label の左に ✓（ぶら下げ）
 *   'problem' 困ったこと。枠に灰色の斜線の網、右上に ✕ の丸
 *   'plain'   普通の見た目（✓ の無い実線の積み木・線は実線。図の型の箱と線の最初の状態）
 *   'dim'     不透明度 0.35 に引く（外れた・関係ない）。active のものは done の見た目（✓ は付けない）に替えてから引く。別の状態を入れると戻る
 *   'show' / 'hide'  出す／消す（状態はそのまま）。状態を入れると hidden のものも出る
 *   'redraw'  線だけ。active の線を、もう一度伸ばす（同じ線で 2 回目の依頼を見せるとき。active でない線なら active にする）
 *   線: idle＝グレーの点線／active＝強調の色の太線（縁つき。伸びる）／done＝実線／problem＝点線＋中央に ✕
 *   行: 'next'＝普通の字／'active'＝マーカー（強調の塗りの箱の中では下線）／'done'＝頭に ✓／'problem'＝斜線の網と ✕／'idle'＝グレー
 *       何も入れていない行は、親の箱の字の色に従う。行の 'hide' は 0.6 秒で薄れて消える（場所は空いたまま）
 *   場面（と扉）の切り替えは 0.8 秒（前半 0.4 秒で地の色へ、後半 0.4 秒で次が出る）。次の場面のステップは切り替えが終わってから始まる
 *   （切り替えのあいだは、次の場面の最初の姿）。場面の最後のステップは、最後の動きと声のあと 1.2 秒止めてから切り替わる（自動で延びる）。
 *   同じ場所で入れ替わるもの（字幕・状態バッジ・帯・label）は前半で消え、後半で出る
 * ■ 余白（check の DOM の検査が「余白が足りない」として数える。目安は MARGIN。疑似 3D の厚み〈tech は 8px〉は箱の外形に含める）
 *   箱の字（label・sub・行・アイコン・出ている ✓）と枠: 左右 16px・上下 10px 以上（書類は右上、付箋は右下の折れ角 34px にも字を置かない）
 *   箱と箱: 24px 以上（座標では厚みの分を足して 32px 以上空ける）／箱と、それを囲む panel・frame の内側の線: 16px 以上
 *   箱と見出し・小見出し・状態バッジ・字幕・下の帯: 24px 以上（帯を出す場面は、箱の下の端〈厚みを含む〉を y 774 までにする）
 *   バッジ・線の札・枠の札（panel・frame の tag）と、ほかの箱・札: 8px 以上／箱は厚みと ✕ の丸を含めてステージ（x 80〜1840・y 250〜880）に収める
 *     （右の端に置く箱は x＋w を 1832 まで。problem の ✕ の丸は右上に 20px 出る）
 *   中の余白の既定（engine.css の .body）: 箱 上下 16・左右 24／row 上下 16・左右 28／doc・panel 上 24・左右 30。真ん中にそろえた label の ✓ は
 *   左の枠から 16px 内側にぶら下がる（足りなければ label が右へずれる）ので、done になる箱は「label の幅＋✓ の幅（1.1 字）×2＋32px」の幅を取る。
 *   build は、字に対して箱が小さそうなとき（幅・高さの見積もり）と、帯に近い箱を「注意」に出す
 *   check は動きの途中も調べる: move・pop・packet・reorder の 1/3 と 2/3（札のある線の packet は線の真ん中〈札の所〉を通る時刻も）、ステップの切り替えの途中（頭＋0.12 秒）で、ノード・バッジ・packet の札の
 *   重なりを「動きの途中: 」として数える（動いているノードが止まっているノードの下〈nodes で前に書いた側・枠の層〉を通るのは数えない）
 * ■ 章の扉（場面の chapter: { title, bridge, reading }）。章の頭に「前の章の困りごと → この章で足すもの」を 1 枚で見せる
 *   chapter: {
 *     title: 'ベクトル：意味の近さを数で測る',   // 省くと場面の title。72px・全角 22 字まで
 *     bridge: '前の章では、答えに要る資料を先に探して渡すことにしました。\nでは、言葉が違っても意味が近い文を、どう見つけるのか。',
 *     reading: '…',                              // 任意。声の読み（省くと bridge を行ごとに文として readings.json で読む）
 *   }
 *   扉の中身: 「章 N / total」（N は場面の no）・題・bridge（38px・\n で 2 行まで・1 行 全角 40 字まで）・全体の章の帯（済んだ章は濃い色、
 *   今の章は強調の色。印が前の章から今の章へ動く）。ヘッダー（ロゴと番組名）は出し、字幕・進み具合・状態バッジは出さない
 *   声: voice.mjs が bridge を声にし、narration/timing.json のその場面の行に step 0 として書く（{ "step": 0, "kind": "door", "file": "NN-00-<hash>.mp3", "sec": … }）。
 *   扉の長さ＝声の前 0.3 秒＋声＋1.2 秒（最短 4 秒。声が無ければ bridge の字の長さから）。narrate-mix は扉の頭＋0.3 秒に置く。
 *   __steps() では扉は door: true・ステップ 1 つ（index 0）。check は <NN>-00.png に撮る。card の場面には付けられない（build がエラー）
 * ■ 動きの使い分け（手本 algomaster の語彙。references/gemini-motion-*.md）: move＝データが流れる・まとまる／pop＝作られる／grow＝関係ができる・
 *   ベクトル・計算の結果／arc＝2 つの向きの差／count＝計算の結果の数／reorder＝順位が変わる／ripple＝注目・一致／type＝AI が生成する／
 *   packet＝運ばれる／dim＝外れた・関係ない。1 つの動きは 0.5〜1.5 秒、at をずらして 1 つずつ順に見せ、ステップの終わりは 1 秒ほど止めて見せる
 * ■ 図の型（figures。書き方と約束は engine/figures/README.md、型ごとのデータは references/expression-patterns.md、見本は examples/figures/）
 *   合う型があれば使い、合わなければ nodes・edges・motion で自由に描く（型に縛られない。型の箱と自分の箱は同じ場面に並べてつなげる）
 *   figures: [{ id: 't', type: 'tree', area: [x, y, 幅, 高さ], ...型のデータ, edit: { 't.2': { sub, dx, dy } }, omit: ['t.4.note'] }]
 *     size: 'auto'（既定。中身が少なければ area に入る最大の倍率〈1.6 倍まで〉で箱・字・札を一律に大きくする）| 'fixed'（型の並べたまま）| 数（倍率。1 以上）
 *     型（27 種。見本は examples/figures の 01〜28）: tree・gitgraph・erd・hierarchy・arch・swimlane・flowchart・state・table・delta・options・contrast・
 *       hub・flow・cycle・dfd・overview・sequence・gantt・timeline・chart・numbers・funnel・pyramid・matrix・screen・venn。area を省くと [100, 270, 1720, 600]
 *     build が普通の nodes・edges に置き換える（名前は <図の id>.<名前>。set・badges・motion・edges の from/to で指せる。今の検査がそのまま効く）
 *     型の箱と線の最初の状態は plain。型から抜けて自由に直すときは node <skill>/scripts/expand.mjs <場面>
 *   steps の motion に書ける決まった動き（型ごとの順で pop・grow・packet・ripple と set・delay に置き換わる。自分で書いた set・delay が勝つ）:
 *     { do: 'reveal', on: 't', at: 0.3, only: ['t.root', 't.1'] }   // 型の決まった順に出す（only: 書いた箱と、その箱へ入る線だけ）
 *     { do: 'trace', on: 't', to: 't.2' }                            // 型の決まった道をたどる（to・from・path・choose などは型ごと）
 *     trace の見た目はどの型も同じ: 通った線は札と一緒に光って伸び、光ったまま残る（戻すときは set で plain）。通った箱は ✓、着いた箱は光る
 * ■ 字の中の記号: ✓ ✕ ⏸ は SVG に置き換えて描く（絵文字の色が付かない）。ほかの絵文字は使えない（build がエラー）
 * ■ ページの引数と操作: ?scene=3（その場面だけ）・?speed=2・?autoplay=0・?capture=1（撮影用。自動で進めない）。キー: Space・←・→
 * ■ 撮影用の関数: window.__frame(dt)・__seek(t)・__duration()・__steps()（層〈扉と場面〉ごとのステップの時刻と motion）・__state()・
 *   __inspect()（今の姿の DOM の検査）・__inspect({ mid: true })（動きの途中の検査。重なりだけ）
 * ===================================================================================== */
(function (global) {
  'use strict';
  const EP = global.EP || {};
  if (!EP.lib || !EP.motion || !EP.nodes || !EP.shapes || !EP.edges || !EP.states || !EP.door || !EP.figures) {
    throw new Error('engine/lib.js・motion.js・nodes.js・shapes.js・edges.js・states.js・door.js・figures.js を engine.js より先に読み込む');
  }
  const LIB = EP.lib, MO = EP.motion, ND = EP.nodes, SH = EP.shapes, ED = EP.edges, FIG = EP.figures, DR = EP.door;
  // 状態の名前と積み上げ（engine/states.js）
  const { SKINS, STATES, stateParts, badgeKey, statusKey, bandKey, resolveScene } = EP.states;
  const { W, H, THEME, clamp, lerp, ease, easeBy, mixLook, accentOf, esc, rich, el, svgEl, place, placeAnchored, edgeGeometry, anchorNode, anchorEdge, fmtNum, textUnits } = LIB;
  const { ICONS, UI_ICON } = global.EP_ICONS;
  const { TONES, CONTAINERS, FRAMELESS, LOOK, CONTAINER_ACTIVE, LINE_LOOK } = ND;
  // ---------------------------------------------------------------- 定数（作品の名前と場面の数は explainer.json から build が入れる）
  const EXPL = global.EXPLAINER || {};
  const SHOW = { name: String(EXPL.name || '解説動画'), total: Number.isInteger(EXPL.total) && EXPL.total > 0 ? EXPL.total : 1 };
  const STAGE = { x0: 80, x1: 1840, y0: 250, y1: 880 };
  const CARD_AREA = { x0: 40, x1: 1880, y0: 40, y1: 1040 };
  const BAND = { y0: 798, y1: 874, maxUnits: 44 };
  const T_STEP = 0.25, T_SLOW = 0.6, T_DRAW = 0.5;
  const T_SCENE = 0.8;  // 場面（と扉）の切り替え。前半 0.4 秒で前の場面が地の色へ、後半 0.4 秒で次が出る。次の場面のステップはこのあとから始まる
  const DIM = 0.35;
  const MIN_SIZE = 24;  // ステージの中の字の大きさの下限（build が注意を出す）
  const CAPTION = { maxUnits: 34, maxLines: 2 };
  const HOLD_AFTER_MOTION = 1.0; // dur を省いたステップで、最後の動きのあとに止めて見せる秒
  const SCENE_HOLD = 1.2;        // 場面の最後のステップは、最後の動きと声のあと、この秒だけ止めてから次へ切り替える
  // 余白の目安（px。check の DOM 検査が「余白が足りない」として数える。疑似 3D の厚みは箱の外形に含める）
  //   padX・padY: 箱の字（label・sub・行・アイコン・✓）と枠の左右・上下／gap: 箱と箱／inset: 箱と、それを囲む panel・frame の内側の線／
  //   chrome: 箱と、ステージの外のもの（見出し・小見出し・状態バッジ・字幕）と下の帯／badge: バッジ・線の札・枠の札と、ほかの箱・バッジ
  const MARGIN = { padX: 16, padY: 10, gap: 24, inset: 16, chrome: 24, badge: 8 };
  // 章の扉（場面の chapter: { title, bridge }）。長さは「声の前 0.3 秒＋声＋tail」と min の長いほう（声が無ければ字の長さから）。
  // anim: 扉の中の動き（今の章の印が前の章から動き、題と bridge が出る）が終わるまでの秒。maxUnits: bridge の 1 行の字数の上限
  const DOOR = { min: 4.0, tail: 1.2, anim: 0.9, maxUnits: 40, maxLines: 2, titleUnits: 22 };
  const KINDS = ['box', 'person', 'ai', 'card', 'note', 'doc', 'file', 'bubble', 'panel', 'frame', 'text', 'icon', 'logo', 'arrow', 'arc', 'bar', 'table', 'span'];
  const GEOM = SH.GEOM;
  const NODE_POS = ['top', 'bottom', 'left', 'right', 'tr', 'tl', 'br', 'bl', 'center', 'right-in', 'left-in'];
  const EDGE_POS = ['above', 'below', 'left', 'right', 'on'];
  const LINE_POS = ['right', 'left', 'top', 'on'];
  const SIDES = ['l', 'r', 't', 'b', 'c']; // c: 箱の真ん中（丸い点へ斜めに入る線。lib.js の sidePoint）
  const EDGE_ARROWS = ['end', 'none', 'both'];
  const TAG_POS = ['left', 'center', 'right'];
  // 第 2 回の部品の値（build が知らない値をエラーにする）。箱の塗り fill・丸の輪 ring の色と輪郭の色 tone は、描く nodes.js の一覧を使う（1 か所で決める）
  const FONTS = ['mono']; // font: 箱の字・線の札の字を等幅に
  const KEYS = {
    scene: ['no', 'title', 'mark', 'subtitle', 'layout', 'chapter', 'figures', 'nodes', 'edges', 'steps'],
    chapter: ['title', 'bridge', 'reading'],
    node: ['id', 'kind', 'x', 'y', 'w', 'h', 'label', 'sub', 'icon', 'iconSize', 'size', 'subSize', 'weight', 'align', 'mark', 'hidden',
      'static', 'layout', 'lines', 'num', 'tag', 'tail', 'lineSize', 'tagPos', 'tagDx', 'iconSide', 'value', 'digits',
      'from', 'to', 'fromGap', 'toGap', 'width', 'center', 'r', 'a0', 'a1', 'between', 'min', 'max', 'labelW', 'shape', 'thick', 'solid', 'state',
      'fill', 'tone', 'ring', 'font', 'aside', 'tagTone', 'radius', 'stack',
      'translucent', 'overlap', 'dotted', 'head', // 第 3 回: 半透明の円・重なってよい印・帯の点線・開いた長方形の仕切りの左の字
      'tagSize', 'padScale'], // 枠の札の字の大きさ・表の中の余白の倍率（図の大きさ size で大きくした図が書く）
    line: ['id', 'text', 'tag', 'tagTone', 'hidden', 'value', 'digits'],
    edge: ['id', 'from', 'to', 'via', 'fromSide', 'toSide', 'fromShift', 'toShift', 'fromGap', 'toGap', 'label', 'arrow', 'hidden', 'draw', 'dotted', 'state',
      'tone', 'weight', 'labelPos', 'labelSeg', 'fromEnd', 'toEnd', 'curve', 'font', 'headTone', 'labelSize'],
    step: ['caption', 'dur', 'set', 'motion', 'badges', 'status', 'band', 'label', 'delay', 'voice', 'reading'],
    badge: ['on', 'text', 'tone', 'icon', 'pos', 'at', 'dx', 'dy', 'until'],
    status: ['text', 'tone', 'icon'],
    band: ['text', 'mark'],
    relabel: ['text', 'size', 'mark'],
  };
  // ---------------------------------------------------------------- 字の長さと秒数（build と共通）
  const VOICE_LEAD = 0.3, VOICE_TAIL = 0.7; // 声の前後の間（narrate-mix の --lead と同じ 0.3 秒）
  function autoDur(caption) {
    const n = Array.from(String(caption || '').replace(/\s/g, '')).length;
    return Math.round(Math.max(3, n / 7 + 1.5) * 10) / 10;
  }
  function sceneKey(file) {
    const m = /^(\d+)/.exec(String(file || ''));
    return m ? m[1].padStart(2, '0') : String(file || '?');
  }
  const round1 = x => Math.round(x * 10) / 10;
  // 声の秒数（build が narration/timing.json から EXPLAINER.voice に入れる。{ "03": { "0": 扉, "1": ステップ 1, … } }）
  const voiceOf = (file, step) => (((global.EXPLAINER || {}).voice || {})[sceneKey(file)] || {})[String(step)];
  // 章の扉（chapter: { title, bridge, reading }）の中身と長さ。title を省くと場面の title
  function normalizeDoor(raw, file) {
    const ch = raw.chapter;
    if (!ch || typeof ch !== 'object' || raw.layout === 'card') return null;
    const bridge = String(ch.bridge == null ? '' : ch.bridge), title = String(ch.title == null ? (raw.title || '') : ch.title);
    const vsec = voiceOf(file, 0);
    const dur = typeof vsec === 'number' && vsec > 0 ? Math.max(DOOR.min, round1(VOICE_LEAD + vsec + DOOR.tail)) : Math.max(DOOR.min, autoDur(bridge));
    return { title, bridge, voice: typeof vsec === 'number' ? vsec : 0, dur };
  }
  // 図の型（figures）を置き換えるときに型へ渡すもの（置き場所の既定・余白・厚み）
  const FIG_ENV = { STAGE, MARGIN, DEPTH: THEME.depth, SKINS };
  const expandFigures = (raw, file) => FIG.expand(raw, file, FIG_ENV);
  function normalizeScene(raw0, file) {
    const raw = expandFigures(raw0, file); // figures と reveal・trace を、普通の nodes・edges・motion に置き換える（無ければそのまま）
    const nodes = SH.resolveGeom((raw.nodes || []).map(n => ({
      ...n, kind: n.kind || 'box', static: n.static !== undefined ? !!n.static : (n.kind === 'text' || n.kind === 'logo'),
    })));
    const texts = {};
    nodes.forEach(n => { texts[n.id] = n.label; LIB.subLines(n).forEach(l => { texts[l.id] = l.text; }); });
    const edges = (raw.edges || []).map(e => ({ arrow: 'end', draw: true, ...e }));
    const count = (raw.steps || []).length;
    let t = 0;
    const steps = (raw.steps || []).map((s, i) => {
      const isLast = i === count - 1;
      const motion = MO.normalizeItems(s.motion, id => texts[id]);
      const motionBad = s.motion != null && !Array.isArray(s.motion); // build がエラーにする（engine は motion 無しとして動く）
      const mEnd = MO.motionEnd(motion);
      const base = typeof s.dur === 'number' ? s.dur : Math.max(autoDur(s.caption), mEnd ? round1(mEnd + HOLD_AFTER_MOTION) : 0);
      // 声（build が narration/timing.json から入れる秒数）が収まるまで延ばす。前に VOICE_LEAD、後に VOICE_TAIL の間を空ける
      const vsec = typeof s.voice === 'number' ? s.voice : voiceOf(file, i + 1);
      const tail = isLast ? SCENE_HOLD : VOICE_TAIL;
      const vmin = typeof vsec === 'number' && vsec > 0 ? round1(vsec + VOICE_LEAD + tail) : 0;
      // 場面の最後のステップは、最後の動きと声のあと SCENE_HOLD 秒止めてから切り替える（急に次の場面へ行かない）
      const dur = Math.max(base, vmin, isLast && mEnd ? round1(mEnd + SCENE_HOLD) : 0);
      const st = { ...s, motion, motionBad, index: i, dur, start: t, end: t + dur };
      t += dur;
      return st;
    });
    return { ...raw, file, key: sceneKey(file), layout: raw.layout === 'card' ? 'card' : 'stage', nodes, edges, steps, dur: t, door: normalizeDoor(raw, file) };
  }
  // 再生の並び: 扉（chapter のある場面の前）と場面を順に並べ、2 つ目からは頭に切り替え T_SCENE 秒を置く。
  // start は切り替えの始まり、中身（扉の動き・場面のステップ）は start＋pre から始まる。total は全体の秒（build も使う）
  function layerPlan(scenes) {
    const out = [];
    scenes.forEach(sc => {
      if (sc.door) out.push({ type: 'door', sc, dur: sc.door.dur });
      out.push({ type: 'scene', sc, dur: sc.dur });
    });
    let t = 0;
    out.forEach((x, j) => { x.pre = j > 0 ? T_SCENE : 0; x.start = t; t += x.pre + x.dur; });
    return { layers: out, total: t };
  }
  // そのステップの delay のいちばん遅いもの（秒）
  const maxDelay = s => Math.max(0, ...Object.values((s && s.delay) || {}).map(Number).filter(Number.isFinite));
  // ---------------------------------------------------------------- 見た目（線の見た目は engine/edges.js）
  // 同じ場所で入れ替わるもの: 前半で前のものが消え、後半で次のものが出る（t はステップの切り替えの進み 0〜1）
  function seqPresence(inA, inB, t) { return inA && inB ? 1 : inA ? 1 - ease(t * 2) : inB ? ease(t * 2 - 1) : 0; }
  const opacityOf = ent => (ent.vis ? (ent.dim ? DIM : 1) : 0);
  const effSkin = ent => (ent.dim && ent.skin === 'active' ? 'back' : ent.skin);
  const edgeSkin = ent => (ent.dim && ent.skin === 'active' ? 'done' : ent.skin);
  const lineSkin = (ent, parent) => ((ent.dim || parent.dim) && ent.skin === 'active' ? 'next' : ent.skin);
  const isGeomKind = k => k === 'arrow' || k === 'arc' || k === 'bar' || k === 'span';
  function nodeLook(n, ent) {
    const skin = n.static ? 'plain' : effSkin(ent);
    if (isGeomKind(n.kind)) return SH.GEOM_LOOK[skin];
    return CONTAINERS.includes(n.kind) && skin === 'active' ? CONTAINER_ACTIVE : LOOK[skin];
  }
  // pop の出方（q: 0〜1）。出るときは拡大＋フェード、消えるときは縮んで薄れる
  function popFactor(pp) {
    if (!pp) return { o: 1, s: 1 };
    if (pp.out) { const p = easeBy('in', pp.q); return { o: 1 - p, s: 1 - 0.4 * p }; }
    return { o: easeBy('out', Math.min(1, pp.q * 1.6)), s: 0.55 + 0.45 * easeBy(pp.ease, pp.q) };
  }
  function setPose(e, ps, s2) {
    const x = ps ? ps.x : 0, y = ps ? ps.y : 0, s = (ps ? ps.s : 1) * s2;
    e.style.transform = x || y || Math.abs(s - 1) > 1e-4 ? `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${s.toFixed(4)})` : '';
  }
  // ---------------------------------------------------------------- 場面の組み立て
  function badgeHtml(b) {
    const ic = b.icon && ICONS[b.icon] ? LIB.svgIcon(ICONS[b.icon]) : '';
    return `${ic}${b.text ? `<span>${rich(b.text)}</span>` : ''}`;
  }
  function buildScene(sc) {
    const P = MO.plan(sc);
    const R = resolveScene(sc, P);
    const root = el('div', 'scene');
    root.dataset.key = sc.key;
    const L = { sc, R, P, el: root, N: {}, E: {}, lineOwner: {}, badges: {}, status: {}, band: {}, caps: {}, pg: null, now: null };
    const byId = {};
    sc.nodes.forEach(n => { byId[n.id] = n; });
    L.byId = byId;
    if (sc.layout === 'stage') {
      root.appendChild(el('div', 'hd', `<div class="hd-no">${sc.no ? `${sc.no} / ${SHOW.total}` : ''}</div>`));
      L.ttl = el('div', 'ttl', rich(sc.title || '', sc.mark).replace(/[、。]/g, c => `<span class="pu">${c}</span>`));
      if (/^[『「（(【〔［]/.test(sc.title || '')) L.ttl.classList.add('open'); // 括弧で始まる見出しは、括弧の左の空きを詰める
      root.appendChild(L.ttl);
      if (sc.subtitle) { L.subttl = el('div', 'subttl', rich(sc.subtitle)); root.appendChild(L.subttl); }
    }
    // どのノード・行が done になるか（✓ の場所を取っておくため）と、frame の ✕ をバッジで出している場面か
    const doneIds = new Set();
    R.frames.forEach(f => Object.entries(f.st).forEach(([id, s]) => { if (s.skin === 'done') doneIds.add(id); }));
    const xBadge = new Set();
    R.frames.forEach(f => f.badges.forEach(b => { if (b.icon === 'xcircle' && !b.text) xBadge.add(b.on); }));
    const back = el('div', 'layer'), geo = el('div', 'layer'), front = el('div', 'layer'), top = el('div', 'layer');
    const svg = svgEl('svg', { class: 'edges', viewBox: `0 0 ${W} ${H}`, width: W, height: H });
    const fxSvg = svgEl('svg', { class: 'edges fx', viewBox: `0 0 ${W} ${H}`, width: W, height: H });
    sc.nodes.forEach(n => {
      let ref;
      if (n.kind === 'arrow') ref = SH.buildArrow(n);
      else if (n.kind === 'arc') ref = SH.buildArc(n);
      else if (n.kind === 'bar') ref = SH.buildBar(n);
      else if (n.kind === 'span') ref = SH.buildSpan(n);
      else {
        ref = ND.buildNode(n, {
          variants: R.variants[n.id],
          check: ND.reservesCheck(n, sc.nodes, id => doneIds.has(id)),
          lineCheck: (n.lines || []).some(l => doneIds.has(l.id)),
          xBadge: n.kind === 'frame' && xBadge.has(n.id),
          typed: P.typeOn,
        });
      }
      L.N[n.id] = ref;
      Object.keys(ref.lines).forEach(id => { L.lineOwner[id] = n.id; });
      (CONTAINERS.includes(n.kind) ? back : GEOM.includes(n.kind) ? geo : front).appendChild(ref.el);
    });
    sc.edges.forEach(e => {
      if (!byId[e.from] || !byId[e.to]) return;
      const ref = ED.buildEdge(e, byId);
      svg.appendChild(ref.g);
      if (ref.lab) top.appendChild(ref.lab);
      L.E[e.id] = ref;
    });
    [back, svg, geo, front, fxSvg, top].forEach(x => root.appendChild(x));
    L.fx = SH.buildFx(sc, fxSvg, top);
    // バッジ（場面の中で使うものを全部先に作る。until で持ち越すものも含む）
    R.frames.forEach(f => f.badges.forEach(b => {
      const k = badgeKey(b);
      if (L.badges[k]) return;
      const be = el('div', `bdg tone-${TONES.includes(b.tone) ? b.tone : 'dark'}${b.text ? '' : ' icon-only'}`, badgeHtml(b));
      top.appendChild(be);
      L.badges[k] = { el: be, b };
    }));
    R.frames.forEach(f => {
      const sk = statusKey(f.status);
      if (sk && !L.status[sk]) {
        const se = el('div', `status tone-${TONES.includes(f.status.tone) ? f.status.tone : 'dark'}`, badgeHtml(f.status));
        se.style.opacity = '0';
        root.appendChild(se);
        L.status[sk] = se;
      }
      const bk = bandKey(f.band);
      if (bk && !L.band[bk]) {
        const be = el('div', 'band', rich(f.band.text, f.band.mark, 'em'));
        be.style.opacity = '0';
        root.appendChild(be);
        L.band[bk] = be;
      }
      if (sc.layout === 'stage' && !(f.caption in L.caps)) {
        const ce = el('div', 'cap', rich(f.caption));
        ce.style.opacity = '0';
        root.appendChild(ce);
        L.caps[f.caption] = ce;
      }
    });
    if (sc.layout === 'stage') {
      const pg = el('div', 'pg');
      const bar = el('div', 'pg-bar');
      const segs = sc.steps.map(() => { const s = el('div', 'pg-seg'); const f = el('div', 'pg-fill'); s.appendChild(f); bar.appendChild(s); return f; });
      const dot = el('div', 'pg-dot');
      bar.appendChild(dot);
      const no = el('div', 'pg-no');
      pg.appendChild(bar);
      pg.appendChild(no);
      root.appendChild(pg);
      L.pg = { bar, segs, dot, no };
    }
    L.rectOf = id => rectNow(L, id);
    return L;
  }
  // reorder: 行の順番 ord のときの、各行の縦のずれ（元の場所からの px）。i 番目の行は「元の i 番目の行の場所」に、
  // それより前の行の高さの差だけずらして置く（元の順番ならずれは 0 ちょうど。行の高さが同じなら元の場所どうしの入れ替え）
  function orderShift(ref, ord) {
    const key = ord.join('|');
    ref.ordCache = ref.ordCache || {};
    if (ref.ordCache[key]) return ref.ordCache[key];
    const orig = ref.n.lines.map(l => l.id), bx = id => ref.lines[id].box;
    const out = {};
    let extra = 0; // ここまでに並べた行の高さの合計 − 元の同じ数の行の高さの合計
    ord.forEach((id, i) => {
      out[id] = bx(orig[i]).y + extra - bx(id).y;
      extra += bx(id).h - bx(orig[i]).h;
    });
    ref.ordCache[key] = out;
    return out;
  }
  function lineShift(L, parent, id) {
    const ps = L.now && L.now.pose[parent], ref = L.N[parent];
    if (!ps || !ps.ord || !ref.lines[id].box) return 0;
    const b = orderShift(ref, ps.ord)[id] || 0;
    if (!ps.ordA || ps.op >= 1) return b;
    return lerp(orderShift(ref, ps.ordA)[id] || 0, b, ps.op);
  }
  // 今の矩形（move・scale のあと）。行は親の場所＋reorder のずれ
  function rectNow(L, id) {
    const n = L.byId[id];
    const ps = L.now ? L.now.pose[id] : null;
    if (n) {
      if (n.kind === 'arrow' && ps) {
        const a = n.p0, b = ps.tip;
        return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y), tip: b };
      }
      if (!ps) return { x: n.x, y: n.y, w: n.w, h: n.h };
      return { x: n.x + ps.x + (1 - ps.s) * n.w / 2, y: n.y + ps.y + (1 - ps.s) * n.h / 2, w: n.w * ps.s, h: n.h * ps.s };
    }
    const owner = L.lineOwner[id];
    if (!owner) return null;
    const lr = L.N[owner].lines[id], pr = rectNow(L, owner), k = pr.w / (L.byId[owner].w || 1); // 親が scale で縮んでいれば、行も同じ倍率で縮む
    if (!lr.box) return null;
    return { x: pr.x + lr.box.x * k, y: pr.y + (lr.box.y + lineShift(L, owner, id)) * k, w: lr.box.w * k, h: lr.box.h * k };
  }
  // ---------------------------------------------------------------- 1 コマの描画（時刻だけで決まる）
  function stepAt(sc, u) {
    let k = 0;
    for (let i = 0; i < sc.steps.length; i++) if (sc.steps[i].start <= u + 1e-9) k = i;
    return k;
  }
  function presence(inA, inB, p) { return inA && inB ? 1 : inB ? p : inA ? 1 - p : 0; }
  function lineAnchor(L, id, pos) {
    const r = rectNow(L, id);
    if (!r) return [0, 0, 0, 0];
    if (pos === 'left') return [r.x - 12, r.y + r.h / 2, -100, -50];
    if (pos === 'top') return [r.x + r.w / 2, r.y - 6, -50, -100];
    if (pos === 'on') return [r.x + r.w / 2, r.y + r.h / 2, -50, -50];
    return [r.x + r.w + 12, r.y + r.h / 2, 0, -50];
  }
  function badgeAnchor(L, b) {
    if (L.N[b.on]) return anchorNode(rectNow(L, b.on), b.pos);
    if (L.E[b.on]) return anchorEdge(L.E[b.on].geo, b.pos, b.at);
    if (L.lineOwner[b.on]) return lineAnchor(L, b.on, b.pos);
    return [0, 0, 0, 0];
  }
  function arcAngles(L, n) {
    if (!Array.isArray(n.between)) return [n.a0 || 0, n.a1 || 0];
    const [a, b] = n.between.map(id => L.byId[id]);
    const pose = L.now.pose;
    return [SH.angleOf(a.p0, pose[a.id].tip), SH.angleOf(b.p0, pose[b.id].tip)];
  }

  function renderNodes(L, A, B, e, dOf, MV) {
    const looks = {};
    L.sc.nodes.forEach(n => {
      const a = A.st[n.id], b = B.st[n.id], d = dOf(n.id), p = ease((e - d) / T_STEP);
      const v = mixLook(nodeLook(n, a), nodeLook(n, b), p);
      looks[n.id] = v;
      const ref = L.N[n.id], ps = MV.pose[n.id], pp = MV.pops[n.id], pf = popFactor(pp);
      const dVis = MO.visStart(pp, d), pVis = dVis === d ? p : ease((e - dVis) / T_STEP); // pop より遅い delay でも pop の時刻に出す
      const o = lerp(opacityOf(a), opacityOf(pp && pp.out ? { ...b, vis: a.vis } : b), pVis) * pf.o;
      if (n.kind === 'arrow') { SH.applyArrow(ref, v, o, ps); return; }
      if (n.kind === 'arc') { SH.applyArc(ref, v, o, ps.g, arcAngles(L, n)); return; }
      if (n.kind === 'bar') { SH.applyBar(ref, v, o, ps, L.P.digits[n.id], L.P.growOn.has(n.id)); setPose(ref.el, ps, pf.s); return; }
      if (n.kind === 'span') { SH.applySpan(ref, v, o, ps); setPose(ref.el, ps, pf.s); return; }
      const lv = ref.lbv.length > 1 ? ref.lbv.map((_, i) => seqPresence(a.lv === i, b.lv === i, (e - d) / T_STEP)) : null;
      ND.applyNode(ref, n, v, o, lv);
      setPose(ref.el, ps, pf.s);
      if (ref.cvs.length) ND.applyCount(ref.cvs, fmtNum(ps.v, L.P.digits[n.id]));
      ref.lbv.forEach(x => ND.applyUnits(x.units, ps.c == null ? 1 : ps.c));
    });
    return looks;
  }
  function renderLines(L, A, B, e, dLine, MV, looks) {
    L.R.lines.forEach(l => {
      const a = A.st[l.id], b = B.st[l.id], pv = looks[l.parent], d = dLine(l.id);
      const p = ease((e - d) / T_STEP), pSlow = ease((e - d) / T_SLOW);
      const res = x => ({ ...x, fg: x.fg === 'inherit' ? pv.fg : x.fg, idl: x.idl === 'inherit' ? pv.idl : x.idl });
      const la = LINE_LOOK[lineSkin(a, A.st[l.parent])] || LINE_LOOK.base, lb = LINE_LOOK[lineSkin(b, B.st[l.parent])] || LINE_LOOK.base;
      const v = mixLook(res(la), res(lb), p);
      const pp = MV.pops[l.id], pf = popFactor(pp);
      const dVis = MO.visStart(pp, d), pVis = dVis === d ? p : ease((e - dVis) / T_STEP); // pop より遅い delay でも pop の時刻に出す
      const po = a.vis && !b.vis && !(pp && pp.out) ? pSlow : pVis;
      const owner = L.N[l.parent], lr = owner.lines[l.id], ps = MV.pose[l.id];
      const o = lerp(opacityOf(a), opacityOf(pp && pp.out ? { ...b, vis: a.vis } : b), po) * pf.o;
      ND.applyLine(lr, v, o, FRAMELESS.includes(owner.n.kind) || !pv.fill ? 0 : accentOf(pv.fill));
      const dy = lineShift(L, l.parent, l.id);
      lr.el.style.transform = dy || pf.s !== 1 ? `translateY(${dy.toFixed(2)}px) scale(${pf.s.toFixed(4)})` : '';
      if (lr.cvs.length) ND.applyCount(lr.cvs, fmtNum(ps.v, L.P.digits[l.id]));
      ND.applyUnits(lr.units, ps.c == null ? 1 : ps.c);
    });
  }
  // 動いたノードにつながる線は、端の今の場所から形を作り直す（同じ場所なら前の形のまま）
  function movedNode(L, id) { const r = rectNow(L, id); return { ...L.byId[id], ...r }; }
  function renderEdges(L, A, B, e, dOf) {
    const pose = L.now.pose;
    const keyOf = id => { const p = pose[id]; return p ? `${p.x},${p.y},${p.s}` : ''; }; // 丸めない（丸めると、同じ時刻でも前のコマ次第で形が変わりうる）
    L.sc.edges.forEach(ed => {
      const ref = L.E[ed.id];
      if (!ref) return;
      const key = `${keyOf(ed.from)}|${keyOf(ed.to)}`;
      if (key !== ref.geoKey) {
        ED.setEdgeGeo(ref, edgeGeometry(ed, { [ed.from]: movedNode(L, ed.from), [ed.to]: movedNode(L, ed.to) }));
        ref.geoKey = key;
      }
      const a = A.st[ed.id], b = B.st[ed.id], d = dOf(ed.id);
      const pDraw = B.drawEase[ed.id] ? easeBy(B.drawEase[ed.id], (e - d) / B.drawDur[ed.id]) : ease((e - d) / (B.drawDur[ed.id] || T_DRAW));
      ED.paintEdge(ref, ed, {
        sa: edgeSkin(a), sb: edgeSkin(b), rdA: a.rd || 0, rdB: b.rd || 0, va: a.vis, oa: opacityOf(a), ob: opacityOf(b),
        p: ease((e - d) / T_STEP), pDraw, past: e >= d, grown: B.drawDur[ed.id] != null,
      });
    });
  }
  // 線の札の今の真ん中と大きさ（packet が札の手前で消えるため。札が無い・出ていなければ null）
  function labelNow(L, id) {
    const ref = L.E[id];
    if (!ref || !ref.lab || ref.side || !ref.labAt || !(parseFloat(ref.lab.style.opacity) > 0.05)) return null; // 横の札（labelPos）は線から離れているので消さない
    return { x: ref.labAt[0], y: ref.labAt[1], w: ref.lab.offsetWidth, h: ref.lab.offsetHeight };
  }
  function renderScene(L, u) {
    const sc = L.sc;
    const k = stepAt(sc, u);
    const e = Math.max(0, u - sc.steps[k].start);
    const A = k > 0 ? L.R.frames[k - 1] : L.R.init, B = L.R.frames[k];
    const MV = MO.evaluate(L.P, k, e);
    L.now = MV;
    L.k = k; L.e = e; // 検査（inspect.js の動きの途中）が、いま動いているノードを知るため
    // delay: そのステップの中で、id ごとに切り替えの始まりを遅らせる（行とバッジは、指定が無ければ親のノードに従う）
    const delay = B.delay || {};
    const dOf = id => Math.max(0, Number(delay[id]) || 0);
    const dLine = id => (delay[id] != null ? dOf(id) : dOf(L.lineOwner[id]));
    const looks = renderNodes(L, A, B, e, dOf, MV);
    renderLines(L, A, B, e, dLine, MV, looks);
    renderEdges(L, A, B, e, dOf);
    const ka = new Set(A.badges.map(badgeKey)), kb = new Set(B.badges.map(badgeKey));
    Object.entries(L.badges).forEach(([key, bd]) => {
      const on = bd.b.on, d = L.lineOwner[on] ? dLine(on) : dOf(on);
      const o = presence(ka.has(key), kb.has(key), ease((e - d) / T_STEP));
      bd.el.style.display = o < 0.002 ? 'none' : '';
      bd.el.style.opacity = o.toFixed(3);
      // 出ていないときも置く（前のコマの場所を残さない）。寄せ（tx・ty %）は大きさから px にして left・top に入れ、
      // transform は出入りの拡大縮小のあいだだけ使う（止まったバッジに transform を残すと、前のコマの縮尺でラスタが揺れる）
      const [x, y, tx, ty] = badgeAnchor(L, bd.b);
      placeAnchored(bd.el, x + (bd.b.dx || 0), y + (bd.b.dy || 0), tx, ty);
      bd.el.style.transform = o > 0.998 || o < 0.002 ? '' : `scale(${(0.92 + 0.08 * o).toFixed(3)})`;
    });
    SH.applyFx(L.fx, MV.fx, id => rectNow(L, id), id => (L.E[id] ? L.E[id].geo : null), id => labelNow(L, id));
    // 字幕・状態バッジ・帯は同じ場所で入れ替わるので、前半で前のものを消し、後半で次のものを出す（2 つが重なって濁らないように）
    const t = e / T_STEP;
    const fade = (map, ka2, kb2) => Object.entries(map).forEach(([key, x]) => {
      const o = seqPresence(key === ka2, key === kb2, t);
      x.style.opacity = o.toFixed(3);
      x.style.display = o < 0.002 ? 'none' : '';
    });
    fade(L.status, statusKey(A.status), statusKey(B.status));
    fade(L.band, bandKey(A.band), bandKey(B.band));
    fade(L.caps, k > 0 ? A.caption : null, B.caption);
    if (L.pg) {
      L.pg.segs.forEach((f, i) => { const s = sc.steps[i]; f.style.width = `${(clamp((u - s.start) / s.dur, 0, 1) * 100).toFixed(2)}%`; });
      const barW = L.pg.bar.offsetWidth, n = sc.steps.length, gap = 8, segW = (barW - gap * (n - 1)) / n;
      const frac = clamp((u - sc.steps[k].start) / sc.steps[k].dur, 0, 1);
      L.pg.dot.style.left = `${(segW + gap) * k + segW * frac}px`;
      L.pg.no.textContent = `${k + 1} / ${n}`;
    }
    return k;
  }
  // ---------------------------------------------------------------- 全体の時間・操作・撮影用の関数
  function boot(allScenes) {
    const q = new URLSearchParams(location.search);
    const capture = q.get('capture') === '1';
    const speedQ = Number(q.get('speed'));
    let speed = Number.isFinite(speedQ) && speedQ > 0 ? speedQ : 1;
    const only = (q.get('scene') || '').split(',').filter(Boolean).map(Number);
    const scenes = allScenes.map(s => normalizeScene(s, s.__file))
      .filter(s => !only.length || only.includes(Number(s.key)))
      .filter(s => s.steps.length);
    LIB.applyThemeCss(document.documentElement);
    document.body.classList.add(`theme-${THEME.name}`);
    if (THEME.depth.on) document.body.classList.add('depth');
    if (capture) document.body.classList.add('capture');
    const frame = document.getElementById('frame');
    const defs = svgEl('svg', { width: 0, height: 0, style: 'position:absolute' });
    defs.innerHTML = '<defs><pattern id="ep-hatch" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">' +
      `<rect width="3.5" height="14" fill="${THEME.hex.gray}"/></pattern></defs>`;
    frame.appendChild(defs);
    // 扉と場面を並べる（2 つ目からは頭に切り替え pre 秒。中身は cStart＝start＋pre から）
    const plan = layerPlan(scenes);
    const layers = plan.layers.map(x => {
      const L = x.type === 'door' ? DR.buildDoor(x.sc, SHOW.total) : buildScene(x.sc); // 扉は engine/door.js
      Object.assign(L, { start: x.start, pre: x.pre, dur: x.dur, cStart: x.start + x.pre });
      frame.appendChild(L.el);
      if (!L.door) ND.settleLayout(L); // 出したまま測る（数の幅・札・✓ の場所・行の場所）。測ったら隠す
      L.el.style.display = 'none';
      return L;
    });
    // ロゴと番組名は場面をまたいで動かさない（場面の層の上に 1 つだけ置く。番号の「N / total」は場面の層の中）
    const chrome = el('div', 'hd hd-global', `<div class="logo"><i></i><i></i><i></i></div><div class="hd-name">${esc(SHOW.name)}</div>`);
    frame.appendChild(chrome);
    const D = plan.total;
    let T = 0, playing = false, cur = { i: 0, k: 0 }, settleUntil = 0;
    function sceneAt(t) { let i = 0; layers.forEach((L, j) => { if (L.start <= t + 1e-9) i = j; }); return i; }
    const renderLayer = (L, c) => (L.door ? DR.renderDoor(L, c) : renderScene(L, c));
    const withHeader = L => L.sc.layout !== 'card'; // 扉にもヘッダー（ロゴと番組名）を出す
    function render(t) {
      if (!layers.length) return;
      const i = sceneAt(t), L = layers[i], u = Math.min(t - L.start, L.pre + L.dur);
      // 切り替え: 前半（pre の半分）で前の場面が地の色へ、後半で次が出る（2 つの配置が重なって濁らないように）。
      // 中身の時刻は切り替えのあとから数える（切り替えのあいだは、次の場面の最初の姿のまま）
      const fading = u < L.pre, half = L.pre / 2;
      const outO = fading && u < half ? 1 - ease(u / half) : 0;
      const inO = !fading ? 1 : u < half ? 0 : ease((u - half) / half);
      layers.forEach((x, j) => { x.el.style.display = (j === i || (j === i - 1 && outO > 0)) ? '' : 'none'; });
      if (outO > 0) { const P = layers[i - 1]; P.el.style.opacity = outO.toFixed(3); renderLayer(P, P.dur); }
      L.el.style.opacity = inO.toFixed(3);
      cur = { i, k: renderLayer(L, Math.max(0, u - L.pre)) };
      const stageNow = withHeader(L), stagePrev = fading && i > 0 && withHeader(layers[i - 1]);
      const hdO = !fading ? (stageNow ? 1 : 0) : stageNow && stagePrev ? 1 : stageNow ? inO : stagePrev ? outO : 0;
      chrome.style.opacity = hdO.toFixed(3);
      chrome.style.display = hdO < 0.002 ? 'none' : '';
    }
    const flat = layers.flatMap(L => (L.door ? [{ start: L.cStart, end: L.cStart + L.dur, wait: DOOR.anim }]
      : L.sc.steps.map(s => ({ start: L.cStart + s.start, end: L.cStart + s.end, wait: Math.max(maxDelay(s), MO.motionEnd(s.motion)) }))));
    function stepIndex(t) { let x = 0; flat.forEach((s, j) => { if (s.start <= t + 1e-6) x = j; }); return x; }
    function seek(t) { T = clamp(t, 0, D); render(T); return T; }
    // ステップの頭へ飛んだら、止まっていても切り替え（最長 0.6 秒＋delay・motion）だけは流して、そのステップの姿を見せる
    const settle = j => { settleUntil = Math.min(D, T + T_SLOW + (flat[j] ? flat[j].wait : 0) + 0.05); };
    function prevStep() { const j = stepIndex(T); const to = T - flat[j].start > 0.5 ? j : Math.max(0, j - 1); seek(flat[to].start); settle(to); }
    function nextStep() { const j = stepIndex(T); if (j + 1 < flat.length) { seek(flat[j + 1].start); settle(j + 1); } else seek(D); }
    function setPlaying(v) { playing = v && T < D - 1e-6; if (!playing && v && T >= D - 1e-6) { seek(0); playing = true; } if (ui) ui.sync(); }
    // 実時間で進める（再生中、または止まっていてもステップの切り替えを流しきるまで）。engine/player.js の requestAnimationFrame が呼ぶ
    function advance(sec) {
      if (playing) { T = Math.min(D, T + sec * speed); render(T); if (T >= D) setPlaying(false); return; }
      if (T < settleUntil) { T = Math.min(settleUntil, T + sec * speed); render(T); }
    }
    let ui = null;
    if (!capture) {
      if (!global.EP_PLAYER) throw new Error('engine/player.js を engine.js より先に読み込む');
      ui = global.EP_PLAYER({ frame, W, H, svgIcon: LIB.svgIcon, UI_ICON, seek, prevStep, nextStep, setPlaying, advance,
        isPlaying: () => playing, getSpeed: () => speed, setSpeed: v => { speed = v; if (ui) ui.sync(); }, currentScene: () => layers[cur.i] });
    }

    global.__frame = dt => { T = Math.min(D, T + (Number(dt) || 0) * speed); render(T); return T; };
    global.__seek = t => seek(Number(t) || 0);
    global.__duration = () => D;
    // __steps(): 層（扉と場面）ごとの時刻。start は切り替えの始まり、ステップの start は中身の時刻。扉は door: true・ステップ 1 つ（index 0）
    global.__steps = () => layers.map(L => (L.door ? {
      key: L.sc.key, file: L.sc.file, no: L.sc.no || 0, title: `扉「${L.sc.door.title}」`, layout: 'door', door: true, start: L.start, end: L.cStart + L.dur,
      steps: [{ index: 0, start: L.cStart, end: L.cStart + L.dur, dur: L.dur, caption: L.sc.door.bridge, motionEnd: DOOR.anim, motion: DR.DOOR_MOTION.map(m => ({ ...m })) }],
    } : {
      key: L.sc.key, file: L.sc.file, no: L.sc.no || 0, title: L.sc.title || '', layout: L.sc.layout, start: L.start, end: L.cStart + L.sc.dur,
      steps: L.sc.steps.map(s => ({ index: s.index + 1, start: L.cStart + s.start, end: L.cStart + s.end, dur: s.dur, caption: s.caption || '',
        motionEnd: MO.motionEnd(s.motion), motion: s.motion.map(m => ({ do: m.do, on: m.on || null, at: m.at, dur: m.dur, ease: m.ease || null,
          ...(m.do === 'packet' ? { onLabel: L.sc.edges.some(e => e.id === m.on && LIB.isOnLabel(e)) } : {}) })) })), // onLabel: 線に乗る札（on）のある線の packet（check が札を通る時刻も撮る）
    }));
    global.__state = () => {
      const L = layers[cur.i];
      if (!L) return { t: T };
      return L.door ? { t: T, scene: L.sc.key, door: true, step: 0, caption: L.sc.door.bridge } : { t: T, scene: L.sc.key, step: cur.k + 1, caption: L.sc.steps[cur.k].caption || '' };
    };
    // opt.mid: 動きの途中の検査（重なりだけを見る。余白・字幕・線の横切りは見ない）
    global.__inspect = opt => (global.EP_INSPECT ? global.EP_INSPECT(layers[cur.i], frame, global.ENGINE_META, opt || {}) : ['engine/inspect.js が読み込まれていない']);
    render(0);
    if (!capture && q.get('autoplay') !== '0') setPlaying(true);
  }
  // ---------------------------------------------------------------- 書き出し（build.mjs が読む）と起動
  global.ENGINE_META = {
    SHOW, W, H, STAGE, CARD_AREA, BAND, CAPTION, SKINS, STATES, TONES, LINE_TONES: ND.LINE_TONES, reservesCheck: ND.reservesCheck, KINDS, CONTAINERS, FRAMELESS, GEOM,
    NODE_POS, EDGE_POS, LINE_POS, SIDES, TAG_POS, KEYS, ICON_NAMES: Object.keys(ICONS), T_SLOW, T_STEP, MIN_SIZE, HANG: ND.HANG, HANG_GAP: ND.HANG_GAP,
    FILLS: ND.FILLS, NODE_TONES: ND.BOX_TONES, FONTS, EDGE_TONES: ED.EDGE_TONES, EDGE_WEIGHTS: ED.EDGE_WEIGHTS, END_MARKS: LIB.END_MARKS,
    SHAPES: LIB.SHAPES, EDGE_ARROWS, FIGURE_AREA: FIG.DEFAULT_AREA, figureTypes: () => FIG.types(), expandFigures,
    MARGIN, DOOR, T_SCENE, SCENE_HOLD, VOICE_LEAD, layerPlan, contentNeed: ND.contentNeed, DEPTH: THEME.depth,
    MOTIONS: MO.MOTIONS, EASE_NAMES: MO.EASE_NAMES, MOTION_KEYS: MO.KEYS, GROWABLE: MO.GROWABLE, THEME_ROLES: LIB.COLOR_ROLES,
    textUnits, subLines: LIB.subLines, autoDur, sceneKey, normalizeScene, stateParts, maxDelay, motionEnd: MO.motionEnd, itemEnd: MO.itemEnd, planMotion: MO.plan, motionFields: MO.fieldsOf,
  };
  if (typeof document !== 'undefined' && typeof SCENES !== 'undefined') {
    if (!global.EXPLAINER) throw new Error('EXPLAINER（作品の設定）が無い。scripts/build.mjs で HTML を作る');
    boot(SCENES); // eslint-disable-line no-undef
  }
})(typeof window !== 'undefined' ? window : globalThis);
