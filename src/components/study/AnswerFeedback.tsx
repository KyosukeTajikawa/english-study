import { ErrorMessage } from "@/components/ui/ResourceStatus";
import type { AnswerState } from "@/lib/hooks/useAnswerSubmission";

/**
 * 正誤と解説（doc/steps/07-study-screen.md）。ステップ8の /review から使う。
 *
 * - 解答済み: 正誤・正解・解説を出す。409（解答済み）のときはその旨も出す
 * - 送信失敗: エラーと再試行の導線を出す。黙って握りつぶさない
 * - それ以外: 何も出さない
 *
 * ★ 解説は Gemini が生成したテキスト。dangerouslySetInnerHTML を使わない。
 */

interface AnswerFeedbackProps {
  state: AnswerState;
  onRetry: () => void;
}

export function AnswerFeedback({ state, onRetry }: AnswerFeedbackProps) {
  if (state.status === "failed") {
    return <ErrorMessage message={state.message} onRetry={onRetry} retryLabel="もう一度送信する" />;
  }
  if (state.status !== "answered") return null;

  const { isCorrect, correctAnswer, explanation, isAlreadyAnswered } = state.result;
  return (
    <section
      aria-label="解答の結果"
      className={`rounded-lg p-5 ${isCorrect ? "bg-green-50 dark:bg-green-950" : "bg-red-50 dark:bg-red-950"}`}
    >
      <h2 className="text-lg font-bold">{isCorrect ? "正解！" : "不正解"}</h2>
      {isAlreadyAnswered && (
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          この問題は解答済みです。最初の解答の結果を表示しています。
        </p>
      )}
      {!isCorrect && (
        <p className="mt-2">
          正解: <span className="font-semibold break-words">{correctAnswer}</span>
        </p>
      )}
      <p className="mt-3 break-words whitespace-pre-wrap text-zinc-700 dark:text-zinc-300">{explanation}</p>
    </section>
  );
}
