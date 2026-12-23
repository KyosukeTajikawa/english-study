/**
 * 正誤判定（doc/steps/07-study-screen.md の 3）。純粋関数。
 *
 * ★ 表記ゆれのルール。後から変えると過去の Attempt.isCorrect と整合しなくなるので、
 *   変更するときは既存の履歴をどう扱うかを先に決めること。
 *   - 前後の空白は無視する（内側の空白は区別する）
 *   - 大文字小文字は区別しない
 *   - 上記の正規化のあと、選択肢の値と完全一致で判定する
 *   - 空の解答（未選択）は常に不正解
 */
export function gradeAnswer(answer: string, correctAnswer: string): boolean {
  const normalized = normalize(answer);
  if (normalized === "") return false;
  return normalized === normalize(correctAnswer);
}

function normalize(value: string): string {
  return value.trim().toLowerCase();
}
