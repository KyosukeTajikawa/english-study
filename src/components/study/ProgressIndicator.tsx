/** 進捗表示（例: 3 / 10 問）。ステップ8の /review から使う。 */

interface ProgressIndicatorProps {
  /** 解答済みの問題数。 */
  answered: number;
  total: number;
}

const FULL_PERCENT = 100;

export function ProgressIndicator({ answered, total }: ProgressIndicatorProps) {
  const max = Math.max(0, total);
  const value = Math.min(Math.max(0, answered), max);
  const percent = max === 0 ? 0 : (value / max) * FULL_PERCENT;

  return (
    <div className="flex items-center gap-3">
      <div
        role="progressbar"
        aria-label="進捗"
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800"
      >
        <div className="h-full bg-zinc-900 transition-[width] dark:bg-zinc-100" style={{ width: `${percent}%` }} />
      </div>
      <p className="shrink-0 text-sm text-zinc-600 dark:text-zinc-400">{`${value} / ${max} 問`}</p>
    </div>
  );
}
