# git

- コミットメッセージは `<type>: <説明>`。type は feat・fix・refactor・docs・test・chore・perf・ci。
- PR は、ベースとの差分全体（`git diff <base>...HEAD`）とすべてのコミットを見て書き、テスト計画を付ける。新しいブランチは `-u` 付きで push する。
- レビューを頼む前に、CI が通っていること、競合がないこと、ベースに追いついていることを確かめる。
