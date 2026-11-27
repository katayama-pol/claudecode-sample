// PreToolUse フック（Edit / Write / Bash / PowerShell の直前に実行される）。
//
// 目的: data/tasks.json を Claude が直接書き換えようとしたらブロックする。
//       （実データはCLI経由で更新する、というプロジェクト規約を機械的に強制するデモ）
//
// 仕組み: Claude Code はツール実行の直前に、このスクリプトへ JSON を標準入力で渡す。
//         終了コード 2 で終了し、stderr にメッセージを出すと、ツール実行はブロックされ、
//         そのメッセージが Claude にフィードバックされる。
//
// 注意: Bash / PowerShell のチェックは「コマンド文字列のパターン照合」です。
//       書き方を変えれば（変数経由でパスを組み立てる等）すり抜けられるため、
//       セキュリティ境界ではありません。確実に守りたい場合は sandboxing を併用します。
//       （→ docs/demo/05-Hooks.md の「permissions.deny との比較」）
//
// クロスプラットフォーム化のため Node で書いている（Windows / mac / Linux 共通で動く）。

const TARGET = "tasks.json";

// シェルコマンドのうち「書き込み」とみなすパターン
const SHELL_WRITE_PATTERNS = [
  />{1,2}\s*["']?[^\s"'|;&]*tasks\.json/, // リダイレクト（> / >>）の書き込み先
  /\btee\b/, // tee
  /\bsed\b[^|;&]*\s-i/, // sed -i（その場編集）
  /\b(mv|cp|rm|truncate)\b/, // 移動・上書き・削除
  /\b(Set-Content|Add-Content|Out-File|Clear-Content|Remove-Item|Move-Item|Copy-Item|New-Item)\b/i, // PowerShell
  /\b(writeFile|appendFile|writeFileSync|appendFileSync)\b/, // node -e などでの書き込み
];

function block(how) {
  console.error(
    `[protect-data フック] data/tasks.json への${how}はブロックされました。` +
      "タスクの追加・更新は CLI（npm run task -- add ...）経由で行ってください。",
  );
  process.exit(2); // 2 = ブロック。stderr が Claude に渡される
}

let input = "";
process.stdin.on("data", (chunk) => (input += chunk));
process.stdin.on("end", () => {
  let payload = {};
  try {
    payload = JSON.parse(input);
  } catch {
    process.exit(0); // 入力が壊れていても安全側（許可）に倒す
  }

  const tool = payload?.tool_name ?? "";
  const toolInput = payload?.tool_input ?? {};

  // Edit / Write: 編集対象のファイルパスで判定
  if (tool === "Edit" || tool === "Write") {
    const normalized = String(toolInput.file_path ?? "").replace(/\\/g, "/");
    if (normalized.endsWith(`data/${TARGET}`)) block("直接編集");
  }

  // Bash / PowerShell: コマンド文字列に tasks.json と書き込み操作の両方が含まれるかで判定
  if (tool === "Bash" || tool === "PowerShell") {
    const command = String(toolInput.command ?? "");
    const touchesTarget = command.includes(TARGET);
    const writes = SHELL_WRITE_PATTERNS.some((re) => re.test(command));
    if (touchesTarget && writes) block(`${tool} コマンドでの書き込み`);
  }

  process.exit(0); // それ以外は許可
});
