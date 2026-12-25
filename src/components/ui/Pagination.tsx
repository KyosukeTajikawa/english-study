/** 一覧のページ送り（前へ / 次へ と件数の範囲）。1ページに収まるときは何も出さない。 */

interface PaginationProps {
  offset: number;
  total: number;
  pageSize: number;
  onPrevious: () => void;
  onNext: () => void;
}

export function Pagination({ offset, total, pageSize, onPrevious, onNext }: PaginationProps) {
  const hasPrevious = offset > 0;
  const hasNext = offset + pageSize < total;
  if (!hasPrevious && !hasNext) return null;

  const first = offset + 1;
  const last = Math.min(offset + pageSize, total);
  return (
    <nav aria-label="ページ送り" className="mt-6 flex items-center justify-between text-sm">
      <button type="button" onClick={onPrevious} disabled={!hasPrevious} className="underline disabled:opacity-40">
        前へ
      </button>
      <span>
        {first}〜{last} 件 / 全 {total} 件
      </span>
      <button type="button" onClick={onNext} disabled={!hasNext} className="underline disabled:opacity-40">
        次へ
      </button>
    </nav>
  );
}
