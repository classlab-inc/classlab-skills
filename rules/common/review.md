# レビュー

- コードを書いたり直したりしたら、code-reviewer で確かめる（TypeScript は typescript-reviewer、Python は python-reviewer）。
- 見る観点は coding・security・testing の各ルールのとおり。
- 重大度ごとの扱い: CRITICAL（セキュリティ・データ消失）はマージ前に必ず直す。HIGH（バグ・大きな品質問題）も直してからマージする。MEDIUM はできれば直す。LOW は任意。
