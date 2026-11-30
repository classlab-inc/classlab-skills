---
paths:
  - "**/*テスト*"
  - "**/*テスト*/**"
  - "**/*test*"
  - "**/*test*/**"
  - "**/*Test*"
  - "**/*Test*/**"
  - "**/*TEST*"
  - "**/*TEST*/**"
  - "**/*.spec.*"
  - "**/e2e/**"
  - "**/playwright.config.*"
  - "**/jest.config.*"
  - "**/phpunit.xml*"
---
# テスト

<!-- 読まれる条件: ファイル名かフォルダ名に テスト・test・Test・TEST を含むもの（資料も含む）。glob は大文字と小文字を区別するので 4 通り書いている。ほかに spec・e2e と、名前に test を含まない設定ファイル。 -->

- 方針（設計でテストを決める・TDD・カバレッジ 80%）は tdd ルール。ここは書き方の細目。
- E2E は重要な利用者の流れに絞る。
- 形は Arrange-Act-Assert。テスト名には振る舞いを書く（例: `returns empty array when no markets match query`）。
- テストが落ちたら、テスト同士の独立性とモックの正しさを先に確かめる。直すのは実装で、テストを直すのはテストが間違っているときだけ。
- E2E は Playwright（e2e-runner エージェント）。
- 言語別: Python は pytest（`pytest --cov`、`pytest.mark` で分類）。PHP は PHPUnit か Pest で、速い単体テストと DB を使う結合テストを分ける。Dart は flutter_test で、状態の遷移（読み込み中 → 成功・失敗・再試行）をすべてテストする。
