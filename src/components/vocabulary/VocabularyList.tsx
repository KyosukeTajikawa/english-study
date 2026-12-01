import Link from "next/link";
import type { Vocabulary } from "@shared/schemas/vocabulary";
import { WORD_TYPE_LABELS } from "./VocabularyForm";

interface VocabularyListProps {
  items: readonly Vocabulary[];
  /** 削除中の ID。そのボタンだけ無効にする。 */
  deletingId: string | null;
  onDelete: (vocabulary: Vocabulary) => void;
}

/** 単語の一覧表示。データ取得や削除の実行は呼び出し側が担う。 */
export function VocabularyList({ items, deletingId, onDelete }: VocabularyListProps) {
  return (
    <ul className="flex flex-col gap-3">
      {items.map((item) => (
        <li
          key={item.id}
          aria-label={item.word}
          className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-lg font-semibold break-words">
                {item.word}
                <span className="ml-2 rounded bg-zinc-100 px-1.5 py-0.5 align-middle text-xs font-normal text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                  {WORD_TYPE_LABELS[item.wordType]}
                </span>
              </p>
              <p className="mt-1 break-words text-zinc-700 dark:text-zinc-300">{item.meaning}</p>
            </div>
            <div className="flex shrink-0 gap-2 text-sm">
              <Link
                href={`/vocabulary/edit?id=${encodeURIComponent(item.id)}`}
                className="rounded-md border border-zinc-300 px-3 py-1 dark:border-zinc-700"
              >
                編集
              </Link>
              <button
                type="button"
                onClick={() => onDelete(item)}
                disabled={deletingId === item.id}
                className="rounded-md border border-red-300 px-3 py-1 text-red-700 disabled:opacity-50 dark:border-red-800 dark:text-red-400"
              >
                {deletingId === item.id ? "削除中…" : "削除"}
              </button>
            </div>
          </div>
          <VocabularyDetails vocabulary={item} />
        </li>
      ))}
    </ul>
  );
}

function VocabularyDetails({ vocabulary }: { vocabulary: Vocabulary }) {
  const { coreImage, examples, source } = vocabulary;
  if (!coreImage && examples.length === 0 && !source) return null;

  return (
    <dl className="mt-3 grid gap-1 text-sm text-zinc-600 dark:text-zinc-400">
      {coreImage && (
        <div>
          <dt className="inline font-medium">コアイメージ: </dt>
          <dd className="inline break-words">{coreImage}</dd>
        </div>
      )}
      {examples.length > 0 && (
        <div>
          <dt className="font-medium">例文</dt>
          <dd>
            <ul className="list-disc pl-5">
              {examples.map((example, index) => (
                <li key={index} className="break-words">
                  {example}
                </li>
              ))}
            </ul>
          </dd>
        </div>
      )}
      {source && (
        <div>
          <dt className="inline font-medium">出典: </dt>
          <dd className="inline break-words">{source}</dd>
        </div>
      )}
    </dl>
  );
}
