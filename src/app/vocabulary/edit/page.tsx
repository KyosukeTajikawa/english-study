import { Suspense } from "react";
import { LoadingMessage } from "@/components/ui/ResourceStatus";
import { EditVocabularyClient } from "./EditVocabularyClient";

/**
 * /vocabulary/edit?id=xxx — 単語の編集。
 *
 * ★ 静的書き出しでは ID を事前に列挙できないので、動的ルートではなくクエリにする。
 * ★ useSearchParams を使う実体は Suspense で囲む。囲まないと `npm run build` が落ちる
 *   （dev では動くので気づけない。doc/steps/05-vocabulary.md の 8）。
 */
export default function EditVocabularyPage() {
  return (
    <Suspense fallback={<LoadingMessage />}>
      <EditVocabularyClient />
    </Suspense>
  );
}
