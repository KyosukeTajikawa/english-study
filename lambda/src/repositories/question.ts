import type { PrismaClient } from "../lib/db.js";
import type { ExistingQuestion } from "../lib/gemini/generate.js";
import type { GeneratedQuestion } from "../lib/gemini/schema.js";

/**
 * Question のデータアクセス。
 *
 * ★ Question は userId を持たない唯一のモデル。必ず vocabulary: { userId } を経由して絞る
 *   （CLAUDE.md の必須ルール 5）。書き込み前は Vocabulary の所有者を確認する。
 * ★ 出題 API のレスポンス用の取得関数はここに置かない（answer / explanation を含めないため、
 *   ステップ7・8で専用の select を作る）。
 */

/** 生成のための既存問題の要約（形式と prompt）。削除済みの単語の問題は返さない。 */
export async function listQuestionSummaries(
  db: PrismaClient,
  userId: string,
  vocabularyId: string,
): Promise<ExistingQuestion[]> {
  return db.question.findMany({
    where: { vocabularyId, vocabulary: { userId, deletedAt: null } },
    select: { format: true, prompt: true },
  });
}

/**
 * 生成した問題を保存し、保存した件数を返す。
 * 単語が別ユーザーのもの・削除済み・存在しないときは何もせず 0。
 */
export async function saveGeneratedQuestions(
  db: PrismaClient,
  userId: string,
  vocabularyId: string,
  questions: readonly GeneratedQuestion[],
  generatedAt: Date,
): Promise<number> {
  if (questions.length === 0) return 0;

  const owned = await db.vocabulary.findFirst({
    where: { id: vocabularyId, userId, deletedAt: null },
    select: { id: true },
  });
  if (!owned) return 0;

  const { count } = await db.question.createMany({
    data: questions.map((question) => ({
      vocabularyId,
      format: question.format,
      prompt: question.prompt,
      choices: [...question.choices],
      answer: question.answer,
      explanation: question.explanation,
      generatedAt,
    })),
  });
  return count;
}
