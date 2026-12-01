"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import type { Vocabulary } from "@shared/schemas/vocabulary";
import { VocabularyList } from "@/components/vocabulary/VocabularyList";
import { ErrorMessage, LoadingMessage } from "@/components/ui/ResourceStatus";
import { deleteVocabulary, listVocabularies } from "@/lib/api/vocabulary";
import { useApiResource } from "@/lib/hooks/useApiResource";

/** 1ページに出す件数。API の上限（LIST_LIMIT_MAX）以下にすること。 */
const PAGE_SIZE = 20;

function lastPageOffset(total: number): number {
  return Math.max(0, Math.floor((total - 1) / PAGE_SIZE) * PAGE_SIZE);
}

const PRIMARY_LINK_CLASS_NAME =
  "rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white dark:bg-zinc-100 dark:text-zinc-900";

/** /vocabulary — 単語帳の一覧。 */
export default function VocabularyPage() {
  const [offset, setOffset] = useState(0);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = useCallback(
    (signal: AbortSignal) => listVocabularies({ limit: PAGE_SIZE, offset }, signal),
    [offset],
  );
  const { state, reload } = useApiResource(load);

  const handleDelete = async (vocabulary: Vocabulary) => {
    if (!window.confirm(`「${vocabulary.word}」を削除しますか？`)) return;

    setDeletingId(vocabulary.id);
    setActionError(null);
    const result = await deleteVocabulary(vocabulary.id);
    setDeletingId(null);
    if (!result.ok) {
      setActionError(result.error.message);
      return;
    }
    reload();
  };

  // ページの最後の1件を消した・別タブで減ったなどで、今のページが空になったら
  // 最後のページへ戻る。空のページを見せない（描画中の state 調整は React の公認パターン）。
  if (state.status === "success" && state.data.items.length === 0 && state.data.total > 0 && offset > 0) {
    setOffset(lastPageOffset(state.data.total));
  }

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold">単語帳</h1>
        <Link href="/vocabulary/new" className={PRIMARY_LINK_CLASS_NAME}>
          単語を登録
        </Link>
      </div>

      {actionError && <ErrorMessage message={actionError} />}

      {state.status === "loading" && <LoadingMessage />}
      {state.status === "error" && <ErrorMessage message={state.message} onRetry={reload} />}
      {state.status === "success" && state.data.total === 0 && <EmptyState />}
      {state.status === "success" && state.data.total > 0 && (
        <>
          <VocabularyList items={state.data.items} deletingId={deletingId} onDelete={handleDelete} />
          <Pagination
            offset={offset}
            total={state.data.total}
            onPrevious={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
            onNext={() => setOffset(offset + PAGE_SIZE)}
          />
        </>
      )}
    </main>
  );
}

function EmptyState() {
  return (
    <div className="rounded-lg border border-dashed border-zinc-300 p-8 text-center dark:border-zinc-700">
      <p className="mb-4 text-zinc-600 dark:text-zinc-400">まだ単語がありません。最初の単語を登録しましょう。</p>
      <Link href="/vocabulary/new" className={PRIMARY_LINK_CLASS_NAME}>
        最初の単語を登録する
      </Link>
    </div>
  );
}

interface PaginationProps {
  offset: number;
  total: number;
  onPrevious: () => void;
  onNext: () => void;
}

function Pagination({ offset, total, onPrevious, onNext }: PaginationProps) {
  const hasPrevious = offset > 0;
  const hasNext = offset + PAGE_SIZE < total;
  if (!hasPrevious && !hasNext) return null;

  const first = offset + 1;
  const last = Math.min(offset + PAGE_SIZE, total);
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
