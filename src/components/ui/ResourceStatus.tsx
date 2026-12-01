/** 読み込み中・エラーの共通表示。各画面の3状態（読み込み中・エラー・空）で使う。 */

export function LoadingMessage({ label = "読み込み中…" }: { label?: string }) {
  return (
    <p role="status" className="py-8 text-center text-zinc-500">
      {label}
    </p>
  );
}

export function ErrorMessage({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-md bg-red-50 p-4 text-red-700 dark:bg-red-950 dark:text-red-300">
      <p>{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="mt-2 text-sm underline">
          もう一度読み込む
        </button>
      )}
    </div>
  );
}
