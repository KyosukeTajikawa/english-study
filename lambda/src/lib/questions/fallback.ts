import { MAX_GENERATION_FAILURES, MAX_QUESTIONS_PER_VOCABULARY_PER_SET } from "../constants.js";

/**
 * 出題時のフォールバック生成の計画（doc/steps/06-question-engine.md の 4）。
 *
 *   保存済み Question で足りる  → 生成しない（Gemini を呼ばない）  ← 通常
 *   足りない                    → 不足分だけ生成                    ← フォールバック
 *
 * ★ 純粋関数。生成そのもの（register.ts の generateAndSaveQuestions）は呼び出し側が
 *   この計画どおりに呼ぶ。生成の主役は夜間バッチ（ステップ9）で、ここは不足を埋めるだけ。
 *
 * 「足りる」かは、同じ単語から1セットに出せる上限（MAX_QUESTIONS_PER_VOCABULARY_PER_SET）を
 * 考慮した出題可能数で判定する。1単語に問題が10問あっても、1セットで出せるのは上限までのため。
 */

export interface FallbackVocabulary {
  id: string;
  generationFailCount: number;
}

export interface GenerationTarget {
  vocabularyId: string;
  count: number;
}

export interface PlanFallbackInput {
  /** 保存済みの問題（間隔条件で除外する前の全体）。 */
  pool: readonly { vocabularyId: string }[];
  /** ユーザーの有効な（削除されていない）単語。 */
  vocabularies: readonly FallbackVocabulary[];
  /** 出したい問題数。 */
  count: number;
}

/** 生成対象の単語ごとの生成数。保存済みで足りるときは空配列。 */
export function planFallbackGeneration({ pool, vocabularies, count }: PlanFallbackInput): GenerationTarget[] {
  const existing = countByVocabulary(pool);
  const servableOf = (id: string) => Math.min(existing.get(id) ?? 0, MAX_QUESTIONS_PER_VOCABULARY_PER_SET);
  const capacity = vocabularies.reduce((sum, vocabulary) => sum + servableOf(vocabulary.id), 0);

  let shortfall = count - capacity;
  if (shortfall <= 0) return [];

  // 問題が少ない単語から補う（初日は問題0件の単語が先頭に来る）。sort は安定なので同数は入力順。
  const eligible = vocabularies
    .filter((vocabulary) => vocabulary.generationFailCount < MAX_GENERATION_FAILURES)
    .filter((vocabulary) => servableOf(vocabulary.id) < MAX_QUESTIONS_PER_VOCABULARY_PER_SET)
    .sort((left, right) => servableOf(left.id) - servableOf(right.id));

  const targets: GenerationTarget[] = [];
  for (const vocabulary of eligible) {
    if (shortfall <= 0) break;
    const amount = Math.min(MAX_QUESTIONS_PER_VOCABULARY_PER_SET - servableOf(vocabulary.id), shortfall);
    targets.push({ vocabularyId: vocabulary.id, count: amount });
    shortfall -= amount;
  }
  return targets;
}

function countByVocabulary(pool: PlanFallbackInput["pool"]): Map<string, number> {
  return pool.reduce(
    (counts, { vocabularyId }) => counts.set(vocabularyId, (counts.get(vocabularyId) ?? 0) + 1),
    new Map<string, number>(),
  );
}
