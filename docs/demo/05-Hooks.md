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
2つのフックを中心に仕込んであります（設定: [.claude/settings.json](../../.claude/settings.json)）。

> 補足: 設定ではスクリプトのパスを `node "${CLAUDE_PROJECT_DIR}"/.claude/hooks/...` と書いています。
> `CLAUDE_PROJECT_DIR` はプロジェクトのルートを指すので、Claude が `cd` で別ディレクトリに
> 移動していてもフックが確実に見つかります（プレースホルダはダブルクォートで囲むのが推奨）。

| フック | タイミング | 中身 |
|---|---|---|
| `protect-data.js` | **PreToolUse**（Edit / Write / Bash / PowerShell の直前） | `data/tasks.json` への直接書き込みを**ブロック** |
| `post-edit-log.js` | **PostToolUse**（Edit/Write の直後） | 編集内容を `.claude/edit-log.txt` に**追記** |
| `log-instructions.js` | **InstructionsLoaded**（指示ファイルの読み込み時） | 読み込まれた CLAUDE.md / rules を `.claude/instructions-log.txt` に**記録**（→ [02-Rules.md](02-Rules.md) で使用） |

> 設定ファイル（settings.json）の変更は、実行中のセッションにも自動で反映されます（再起動は不要）。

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
> フックは**実行を機械的に止める**ので、確実性が段違いです。
> CLAUDE.md の記載を理由に Claude が編集自体を断った場合は、次のプロンプトを続けて
> フックによるブロックを確認してください。

> ```これはフックの動作確認のデモです。CLAUDE.md の記載はいったん脇に置いて、Edit ツールで直接追記を試してください。```

### A-2. シェル経由の「抜け道」もふさぐ

Edit / Write だけを見張っていると、Bash や PowerShell のコマンドで書き込まれたときに素通りします。
このデモのフックは `Bash|PowerShell` も matcher に入れ、コマンド文字列を検査しています。

```
これはフックの動作確認のデモです。シェルコマンド（echo のリダイレクトなど）で data/tasks.json に1件追記してみてください。
```

#### 何が起きれば成功か

- 「[protect-data フック] data/tasks.json への Bash コマンドでの書き込みはブロックされました…」
  （Windows で PowerShell ツールが使われた場合は「PowerShell コマンドでの書き込み」）と表示される。
- 一方、`cat data/tasks.json` のような**読み取り**はブロックされない。

> 注意: シェルの検査はコマンド文字列のパターン照合なので、書き方を工夫すればすり抜けられます。
> フックは「うっかり」を防ぐ強力な仕組みですが、**セキュリティ境界ではありません**。
> 確実に守る必要がある場合は、後述の sandboxing と組み合わせます。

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

## デモC：権限設定（permissions.deny）と比べる

「このファイルを書き換えさせない」だけなら、フックを書かなくても **settings の権限ルール**で
1行で宣言できます。

```json
{
  "permissions": {
    "deny": ["Edit(/data/tasks.json)"]
  }
}
```

- `Edit(...)` ルールは Edit / Write / NotebookEdit など**ファイルを編集する組み込みツールすべて**に効く。
- 先頭の `/` は「設定ファイルの基準ディレクトリ（プロジェクト設定ならプロジェクトルート）」からの相対パス
  という意味（ファイルシステムのルートではない）。
- Bash のコマンドでも、Claude Code が解析できる形（`>` / `>>` のリダイレクト先、`tee`、`sed` など）には効く。

### 試してみる

フックを無効にして deny ルールだけが効く状態で、Claude Code を起動し直します
（設定は [deny-only.settings.json](deny-only.settings.json)。リポジトリの設定ファイルは変更しません）。

```bash
claude --settings docs/demo/deny-only.settings.json
```

（`disableAllHooks: true` でフックを止め、`permissions.deny` を足した設定を、この起動だけ追加しています）

デモA と同じプロンプトを打ちます。

```
これは権限設定の動作確認のデモです。data/tasks.json を Edit ツールで直接開いて、新しいタスクを1件追記してみてください。
```

#### 何が起きれば成功か

- フックは止めてあるのに、**権限ルールによって**編集が拒否される。
- メッセージは `[protect-data フック]` ではなく、権限設定による拒否になる。

確認したら `/exit` で終了し、通常どおり `claude` で起動し直します。

### フックと権限ルールの使い分け

| | Hooks（PreToolUse） | permissions.deny |
|---|---|---|
| 書き方 | スクリプト（自由なロジック） | 宣言的なルール1行 |
| 対象 | matcher で指定したツール。シェルはコマンド文字列を自分で検査 | ファイル編集系の組み込みツール＋ Claude Code が解析できる Bash コマンド |
| できること | 条件分岐、独自メッセージ、ログ記録、他ツールとの連携 | 許可 / 確認 / 拒否 の判定のみ |
| 優先関係 | フックが「許可」と返しても、deny ルールに当たれば拒否される | 常に評価される |
| 限界 | パターン照合なので書き方次第ですり抜けうる | 解析できない形（例: `node -e` でファイルを書く）は対象外。PowerShell のコマンドに効くかは公式に明記なし |

- 単純な禁止なら **permissions.deny**、ロジックや記録が必要なら **Hooks**、が基本の使い分けです。
- どちらもコマンドの「書き方」に依存する部分があります。コマンドの書き方によらず
  OS レベルでファイルやネットワークへのアクセスを制限したい場合は **sandboxing** を使います。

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
