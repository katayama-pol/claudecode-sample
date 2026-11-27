// InstructionsLoaded フック（CLAUDE.md や .claude/rules/*.md が文脈に読み込まれたときに実行される）。
//
// 目的: 「どの指示ファイルが、いつ・なぜ読み込まれたか」を .claude/instructions-log.txt に記録する。
//       Rules の paths による条件付きロードが本当に起きたかを、目で確認するためのデモ。
//
// 仕組み: 読み込まれたファイルの情報が JSON で標準入力に渡される。主なフィールド:
//   - file_path          … 読み込まれたファイルの絶対パス
//   - load_reason        … session_start（起動時）/ path_glob_match（paths に一致）/
//                          include（@ インポート）/ nested_traversal / compact
//   - trigger_file_path  … 遅延ロードのきっかけになったファイル（path_glob_match のとき等）
// このイベントは観測用（ブロックや判断はできない）なので、常に終了コード 0 で終わる。

import { appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(here, "..", "..");
const logFile = join(here, "..", "instructions-log.txt");

// プロジェクト内のパスは相対表記にして読みやすくする
function shorten(p) {
  if (!p) return "";
  const rel = relative(projectRoot, p);
  return rel.startsWith("..") ? p : rel.replace(/\\/g, "/");
}

let input = "";
process.stdin.on("data", (chunk) => (input += chunk));
process.stdin.on("end", () => {
  let payload = {};
  try {
    payload = JSON.parse(input);
  } catch {
    process.exit(0);
  }

  const reason = payload?.load_reason ?? "?";
  const file = shorten(payload?.file_path);
  const trigger = payload?.trigger_file_path
    ? `  ← ${shorten(payload.trigger_file_path)} を扱ったため`
    : "";
  const line = `${new Date().toISOString()}  ${reason.padEnd(15)}  ${file}${trigger}\n`;

  try {
    appendFileSync(logFile, line, "utf-8");
  } catch {
    // ログ失敗は無視（フックでメインの作業を止めない）
  }
  process.exit(0);
});
