/** 入力欄の下に出すフィールド別エラー。id は aria-describedby から参照する。 */
export function FieldError({ id, messages }: { id: string; messages: readonly string[] | undefined }) {
  if (!messages || messages.length === 0) return null;
  return (
    <p id={id} role="alert" className="mt-1 text-sm text-red-600 dark:text-red-400">
      {messages.join(" ")}
    </p>
  );
}

export const INPUT_CLASS_NAME =
  "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-base text-zinc-900 " +
  "focus:border-zinc-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100";

export const LABEL_CLASS_NAME = "mb-1 block text-sm font-medium text-zinc-700 dark:text-zinc-300";
