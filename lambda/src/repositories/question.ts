import type { PrismaClient } from "../lib/db.js";
import type { ExistingQuestion } from "../lib/gemini/generate.js";
import type { GeneratedQuestion } from "../lib/gemini/schema.js";
import type { ServableQuestion } from "../lib/questions/selection.js";

/**
 * Question のデータアクセス。
 *
 * ★ Question は userId を持たない唯一のモデル。必ず vocabulary: { userId } を経由して絞る
 *   （CLAUDE.md の必須ルール 5）。書き込み前は Vocabulary の所有者を確認する。
 * ★ 出題 API のレスポンス用の取得関数は answer / explanation を select しない専用のものにする
 *   （ステップ8）。判定用の getGradableQuestion を流用しないこと。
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
 * 出題選択の対象になる問題（ユーザーの有効な単語のもの全件）。
 *
 * ★ answer / explanation は select しない。選択には不要で、出題 API に漏れる経路を作らないため。
 * 件数は「単語数 × TARGET_QUESTIONS_PER_VOCABULARY」程度で頭打ちになり、取得する列も小さいので
 * ページングしない。間隔条件の絞り込みと段階的緩和は selection.ts の partitionByInterval で行う。
 */
export async function listServableQuestions(db: PrismaClient, userId: string): Promise<ServableQuestion[]> {
  return db.question.findMany({
    where: { vocabulary: { userId, deletedAt: null } },
    select: { id: true, vocabularyId: true, format: true, lastServedAt: true },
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

export interface GradableQuestion {
  id: string;
  answer: string;
  explanation: string;
}

/**
 * 解答の判定に使う問題（正解と解説）。別ユーザーの問題・存在しない問題は null。
 *
 * ★ この戻り値を出題 API のレスポンスに使わないこと（answer を含む）。
 * ★ 単語の deletedAt では絞らない。その日のセットは固定なので、途中で単語を削除しても
 *   残りの問題に解答できるようにする（絞ると進捗が 10 問に届かなくなる）。
 */
export async function getGradableQuestion(
  db: PrismaClient,
  userId: string,
  id: string,
): Promise<GradableQuestion | null> {
  return db.question.findFirst({
    where: { id, vocabulary: { userId } },
    select: { id: true, answer: true, explanation: true },
  });
}
