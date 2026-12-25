"use client";

import { useCallback, useState } from "react";
import type { HistoryItem } from "@shared/schemas/study";
import { Pagination } from "@/components/ui/Pagination";
import { ErrorMessage, LoadingMessage } from "@/components/ui/ResourceStatus";
import { listHistory } from "@/lib/api/history";
import { useApiResource } from "@/lib/hooks/useApiResource";

/** 1ページに出す件数。API の上限（LIST_LIMIT_MAX）以下にすること。 */
const PAGE_SIZE = 20;

const DATE_TIME_FORMAT = new Intl.DateTimeFormat("ja-JP", { dateStyle: "medium", timeStyle: "short" });

/**
 * /history — 学習履歴。新しい順、ページング付き（doc/steps/07-study-screen.md の 6）。
 * ★ 問題文は Gemini が生成したテキスト。dangerouslySetInnerHTML を使わない。
 */
export default function HistoryPage() {
  const [offset, setOffset] = useState(0);
  const load = useCallback((signal: AbortSignal) => listHistory({ limit: PAGE_SIZE, offset }, signal), [offset]);
  const { state, reload } = useApiResource(load);

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
      <h1 className="mb-6 text-2xl font-bold">学習履歴</h1>

      {state.status === "loading" && <LoadingMessage />}
      {state.status === "error" && <ErrorMessage message={state.message} onRetry={reload} />}
      {state.status === "success" && state.data.total === 0 && <EmptyState />}
      {state.status === "success" && state.data.total > 0 && (
        <>
          <ul className="flex flex-col gap-3">
            {state.data.items.map((item) => (
              <HistoryEntry key={item.id} item={item} />
            ))}
          </ul>
          <Pagination
            offset={offset}
            total={state.data.total}
            pageSize={PAGE_SIZE}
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
    <p className="rounded-lg border border-dashed border-zinc-300 p-8 text-center text-zinc-600 dark:border-zinc-700 dark:text-zinc-400">
      まだ解答履歴がありません。毎日の復習で解答すると、ここに記録されます。
    </p>
  );
}

function HistoryEntry({ item }: { item: HistoryItem }) {
  return (
    <li aria-label={item.word} className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
      <div className="flex items-start justify-between gap-3">
        <p className="font-semibold break-words">{item.word}</p>
        <span
          className={`shrink-0 rounded px-2 py-0.5 text-xs font-medium ${
            item.isCorrect
              ? "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300"
              : "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
          }`}
        >
          {item.isCorrect ? "正解" : "不正解"}
        </span>
      </div>
      <p className="mt-2 break-words whitespace-pre-wrap text-zinc-700 dark:text-zinc-300">{item.prompt}</p>
      <div className="mt-2 grid gap-0.5 text-sm text-zinc-600 dark:text-zinc-400">
        <p>
          あなたの解答: <span className="break-words">{item.answer}</span>
        </p>
        {!item.isCorrect && (
          <p>
            正しい答え: <span className="font-medium break-words">{item.correctAnswer}</span>
          </p>
        )}
        <time dateTime={item.answeredAt} className="text-xs">
          {DATE_TIME_FORMAT.format(new Date(item.answeredAt))}
        </time>
      </div>
    </li>
  );
}
