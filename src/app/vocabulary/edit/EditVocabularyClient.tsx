"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";
import type { Vocabulary, VocabularyInput } from "@shared/schemas/vocabulary";
import { ErrorMessage, LoadingMessage } from "@/components/ui/ResourceStatus";
import { VocabularyForm } from "@/components/vocabulary/VocabularyForm";
import type { ApiResult } from "@/lib/api-client";
import { getVocabulary, updateVocabulary } from "@/lib/api/vocabulary";
import { useApiResource } from "@/lib/hooks/useApiResource";

const MISSING_ID_MESSAGE = "編集する単語が指定されていません。";

/** 編集画面の実体。useSearchParams を使うため page.tsx の Suspense の内側に置く。 */
export function EditVocabularyClient() {
  const id = useSearchParams().get("id") ?? "";

  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-4 py-8">
      <Link href="/vocabulary" className="text-sm text-zinc-600 underline dark:text-zinc-400">
        単語帳へ戻る
      </Link>
      <h1 className="mt-2 mb-6 text-2xl font-bold">単語を編集</h1>
      {id ? <EditForm id={id} /> : <ErrorMessage message={MISSING_ID_MESSAGE} />}
    </main>
  );
}

function EditForm({ id }: { id: string }) {
  const router = useRouter();
  const load = useCallback((signal: AbortSignal) => getVocabulary(id, signal), [id]);
  const { state, reload } = useApiResource<Vocabulary>(load);

  const handleSubmit = async (input: VocabularyInput): Promise<ApiResult<Vocabulary>> => {
    const result = await updateVocabulary(id, input);
    if (result.ok) router.push("/vocabulary");
    return result;
  };

  if (state.status === "loading") return <LoadingMessage />;
  if (state.status === "error") return <ErrorMessage message={state.message} onRetry={reload} />;
  // key で ID ごとにフォームの初期値を作り直す。
  return <VocabularyForm key={state.data.id} initialValue={state.data} submitLabel="保存する" onSubmit={handleSubmit} />;
}
