"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { VocabularyInput } from "@shared/schemas/vocabulary";
import { VocabularyForm } from "@/components/vocabulary/VocabularyForm";
import { createVocabulary } from "@/lib/api/vocabulary";

/** /vocabulary/new — 単語の新規登録。 */
export default function NewVocabularyPage() {
  const router = useRouter();

  const handleSubmit = async (input: VocabularyInput) => {
    const result = await createVocabulary(input);
    if (result.ok) router.push("/vocabulary");
    return result;
  };

  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-4 py-8">
      <Link href="/vocabulary" className="text-sm text-zinc-600 underline dark:text-zinc-400">
        単語帳へ戻る
      </Link>
      <h1 className="mt-2 mb-6 text-2xl font-bold">単語を登録</h1>
      <VocabularyForm submitLabel="登録する" onSubmit={handleSubmit} />
    </main>
  );
}
