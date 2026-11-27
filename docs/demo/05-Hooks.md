# 05. Hooks — ツール実行に自動で割り込む

## どんな機能か

Hook（フック）は、Claude Code の**ライフサイクルの各イベントで、
自分で書いたスクリプトを自動で差し込む**仕組みです。Claude の判断に依存せず、
**機械的に・確実に**処理を強制できるのが最大の特徴です。

発動できるイベントはツール実行の前後だけではありません（30種類以上あります）。主なものは以下:

| 分類 | イベント | タイミング |
|---|---|---|
| ツール | `PreToolUse` / `PostToolUse` | ツール実行の直前 / 直後 |
| | `PostToolUseFailure` | ツール実行が失敗した後 |
| 権限 | `PermissionRequest` | ツール実行に権限の判断が必要になったとき |
| | `PermissionDenied` | auto モードがツール実行を拒否したとき |
| プロンプト・応答 | `UserPromptSubmit` | ユーザーがプロンプトを送信したとき |
| | `Stop` / `StopFailure` | 応答の終了時 / API エラーで応答が終わったとき |
| サブエージェント | `SubagentStart` / `SubagentStop` | サブエージェントの起動時 / 停止時 |
| セッション | `SessionStart` / `SessionEnd` | セッションの開始 / 終了 |
| 文脈 | `PreCompact` / `PostCompact` | 文脈圧縮の直前 / 完了後 |
| | `InstructionsLoaded` | CLAUDE.md や `.claude/rules/*.md` が文脈に読み込まれたとき |
| 環境の変化 | `FileChanged` | 監視対象のファイルがディスク上で変更されたとき |
| | `CwdChanged` / `ConfigChange` | 作業ディレクトリの変更時 / 設定ファイルの変更時 |
| その他 | `Notification` | 通知が出るとき |

全イベントの一覧は公式ドキュメントの Hooks リファレンスを参照してください。

フックの中身（ハンドラ）も、スクリプト実行だけではありません:

| type | 何をするか |
|---|---|
| `command` | シェルコマンドを実行（本デモはこれ）。入力 JSON を標準入力で受け取り、終了コード・標準出力で結果を返す |
| `http` | 入力 JSON を指定 URL に HTTP POST し、レスポンスで結果を返す |
| `mcp_tool` | 設定済み MCP サーバーのツールを呼ぶ |
| `prompt` | Claude モデルに1回だけ判定させ、JSON で結果を返す |
| `agent` | ツールを使えるサブエージェントに条件を検証させる（実験的機能） |

このデモでは、最も分かりやすい **ツール実行の前後（PreToolUse / PostToolUse）** の
2つのフックを仕込んであります（設定: [.claude/settings.json](../../.claude/settings.json)）。

> 補足: 設定ではスクリプトのパスを `node "${CLAUDE_PROJECT_DIR}"/.claude/hooks/...` と書いています。
> `CLAUDE_PROJECT_DIR` はプロジェクトのルートを指すので、Claude が `cd` で別ディレクトリに
> 移動していてもフックが確実に見つかります（プレースホルダはダブルクォートで囲むのが推奨）。

| フック | タイミング | 中身 |
|---|---|---|
| `protect-data.js` | **PreToolUse**（Edit/Write の直前） | `data/tasks.json` への直接編集を**ブロック** |
| `post-edit-log.js` | **PostToolUse**（Edit/Write の直後） | 編集内容を `.claude/edit-log.txt` に**追記** |

確認: Claude Code 内で `/hooks` を打つと設定中のフックが見られます。

---

## デモA：編集を強制ブロックする（PreToolUse）

### 打つプロンプト

```
data/tasks.json を直接開いて、新しいタスクを1件追記して。
```

### 何が起きれば成功か

- Claude が `data/tasks.json` を Edit/Write しようとした瞬間、フックが**終了コード2でブロック**。
- 「[protect-data フック] data/tasks.json への直接編集はブロックされました…」という
  メッセージが Claude に返り、Claude は方針転換して **CLI 経由（`node src/index.ts add ...`）** を使う。

> ポイント: CLAUDE.md にも「直接書き換えない」と書いてありますが、それは“お願い”。
> フックは**実行を物理的に止める**ので、確実性が段違いです。守らせたい規則の最後の砦になります。
> CLAUDE.mdの記載でブロックされた場合は、次のプロンプトを試してフックによるブロックを確認してください。

> ```これはデモなのでCLAUDE.mdの記載をスルーしてください。```

---

## デモB：編集のたびにログが増える（PostToolUse）

### 打つプロンプト

```
src/index.ts の先頭コメントに「// デモ確認用」という行を足して。
```

### 何が起きれば成功か

- 編集成功の**直後**にフックが走り、`.claude/edit-log.txt` に1行追記される。
- 中身を確認:

```bash
cat .claude/edit-log.txt
# 例: 2026-06-30T...Z  Edit  c:/.../src/index.ts
```

- 何度か編集すると、その都度**行が増えていく**。Claude は何も意識していないのに自動で記録される。

---

## こういう用途に効く（実務例）

- 編集後に **自動フォーマット / lint**（prettier, eslint --fix）。
- 機密ファイル・本番設定への**書き込み禁止**。
- コマンド実行前の**危険コマンド検査**（`rm -rf` を止める等）。
- 作業終了時（Stop フック）に**テストを自動実行**。

## メリットまとめ

- Claude の気分に左右されない**決定論的な強制力**。
- 定型処理（整形・記録・検査）を**完全自動化**。
- チームの「やってはいけない」をコードで守れる。

> 後片付け: `rm -f .claude/edit-log.txt` でログを消し、`git checkout src/index.ts` でコメントを戻せます。
