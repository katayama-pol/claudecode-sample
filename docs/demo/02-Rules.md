# 02. Rules — 規約を部品化し、条件付きでロードする

## どんな機能か

「Rules（ルール）」は、守ってほしい規約を `.claude/rules/` ディレクトリに**独立したファイル**として
置いておく仕組みです。Claude Code が自動でロードします。CLAUDE.md の `@` インポートとは**別の仕組み**です。

ロードのされ方はフロントマターの `paths` で2通りに分かれます。

| 種類 | フロントマター | ロードされるタイミング |
|---|---|---|
| 常時ロード | `paths` **なし** | セッション開始時（CLAUDE.md と同様、常に効く） |
| 条件付きロード | `paths: [...]` **あり** | Claude がそのglobに一致するファイルを**読む・書く・編集する**とき |

このデモのルール:

- [.claude/rules/coding-style.md](../../.claude/rules/coding-style.md) … `paths: ["src/**/*.ts"]`（条件付き）
- [.claude/rules/git-style.md](../../.claude/rules/git-style.md) … `paths` なし（常時）

> 補足:
> - `.claude/rules/` 配下はサブディレクトリも再帰的に探索されます。
> - 全プロジェクト共通の個人ルールは `~/.claude/rules/` に置けます。
> - `@` インポートは **CLAUDE.md の機能**として公式に説明されています。
>   Rules ファイル内での `@` の扱いは公式ドキュメントに明記がないため、
>   他ファイルの取り込みは CLAUDE.md 側で行うのが安全です。

## デモA：常時ロードのルール（git-style）

```
このプロジェクトのコミットメッセージの規約は？
```

### 何が起きれば成功か

- `paths` なしの git-style.md が常時ロードされているため、何も読ませなくても
  「Conventional Commits 形式」「種別は feat/fix/...」と即答する。

## デモB：条件付きロードのルール（coding-style）

coding-style.md は `src/**/*.ts` を**読む・書く・編集する**ときに自動ロードされます。
質問で確認するのではなく、**コード変更を通じてルールが自動で効く**ことを体感します。

> ポイント: 「メッセージは日本語」「エラーは `エラー: ` で始める」といったルールは、
> 既存コードを見れば最近のモデルは自然に真似します。それではルールが効いたのか
> コードを真似ただけなのか区別できません。そこで coding-style.md には、
> **既存コードからは推測できないルール**を入れてあります:
>
> - 警告（処理は続けるもの）は `注意: ` で始め、`console.warn` で出力する
> - 新しく追加・変更した関数には、日本語1行の JSDoc コメントを付ける
>
> 既存コードには警告メッセージも JSDoc も1つもないので、これらが守られたら
> ルールが読み込まれた証拠になります。

### B-1. 小さな機能追加を頼む

```
src/index.ts の done コマンドで、すでに完了済みのタスクを指定した場合にその旨を伝えるメッセージを追加して。
```

### 何が起きれば成功か

Claude が `src/index.ts` を読む → `src/**/*.ts` にマッチ → coding-style.md が自動ロードされる。
その結果、**ルールを指示していないのに**以下が守られます:

- 完了済みの通知が **`console.warn` で、`注意: ` で始まる**（警告メッセージのルール）
  - 例: ``console.warn(`注意: タスク #${target.id} はすでに完了しています。`);``
- 変更した `done` 関数に **日本語の JSDoc コメント**が付く（JSDoc のルール）
- メッセージが日本語、インデント2スペース・セミコロンあり（既存コードからも推測できるルール）

### B-2. ルールが読み込まれた瞬間をログで確認する

このデモでは、指示ファイルが読み込まれるたびに記録する **InstructionsLoaded フック**
（[.claude/hooks/log-instructions.js](../../.claude/hooks/log-instructions.js)）を仕込んであります。

```bash
cat .claude/instructions-log.txt
```

```
2026-11-28T12:03:17.255Z  include          .claude/architecture.md
2026-11-28T12:03:17.259Z  session_start    .claude/rules/git-style.md
2026-11-28T12:03:17.261Z  session_start    CLAUDE.md
2026-11-28T12:05:00.000Z  path_glob_match  .claude/rules/coding-style.md  ← src/index.ts を扱ったため
```

（起動時の3行は同時に読み込まれるため、順番は前後することがあります）

- 起動時（`session_start`）には CLAUDE.md と、`paths` なしの git-style.md が読み込まれる。
  architecture.md は CLAUDE.md の `@` インポート経由（`include`）で読み込まれる。
- coding-style.md は起動時には**読み込まれず**、`src/index.ts` を扱った時点で初めて
  `path_glob_match` として読み込まれる。これが条件付きロードの証拠です。

### B-3. ルールの出どころを Claude に聞く

```
いま追加したコードで、どの規約ファイルに従ったか教えて。
```

→ coding-style.md を根拠として挙げるはずです。

> 確認したらコード変更を元に戻します: `git checkout src/index.ts`
> ログを消すには: `rm -f .claude/instructions-log.txt`

`paths` の本当の価値:

- **自動注入**: 該当ファイルを扱うとき、聞かなくてもルールが文脈に入る
- **文脈の効率化**: 関係ない作業のときにルールでトークンを消費しない
- **整理**: 規約をテーマ別ファイルに分割して管理できる

## メリットまとめ

- 規約を**テーマ別ファイルに分割**して管理できる（再利用・差分レビューがしやすい）。
- `paths` で**関連する作業のときだけ**ルールを自動注入 → 文脈の無駄遣いを防ぐ。
- CLAUDE.md を肥大化させずに済む。
