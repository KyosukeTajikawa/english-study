import type { HistoryList, HistoryQuery } from "@shared/schemas/study";
import { Prisma } from "../generated/prisma/client.js";
import type { PrismaClient } from "../lib/db.js";
import type { AttemptStat } from "../lib/questions/selection.js";

/**
 * Attempt のデータアクセス。
 *
 * ★ Attempt は毎日増え続ける。全件をロードせず、DB 側で問題ごとに集計する
 *   （doc/steps/06-question-engine.md の 2「attemptStats を集計済みで渡す理由」）。
 * ★ Attempt は userId を持つので、必ず userId で絞る（必須ルール 4）。
 */

/**
 * 指定した問題ごとの正解数・誤答数・最終解答日時・最後の解答が正解か。
 * 一度も解答されていない問題は結果に含まれない。
 *
 * (questionId, isCorrect) で groupBy し、正解側と誤答側の最終解答日時を比べて
 * 「最後の解答」を決める。1クエリで済み、行数は問題数 × 2 を超えない。
 */
export async function listAttemptStats(
  db: PrismaClient,
  userId: string,
  questionIds: readonly string[],
): Promise<AttemptStat[]> {
  if (questionIds.length === 0) return [];

  const groups = await db.attempt.groupBy({
    by: ["questionId", "isCorrect"],
    where: { userId, questionId: { in: [...questionIds] } },
    _count: { _all: true },
    _max: { answeredAt: true },
  });

  const byQuestion = groups.reduce((stats, group) => {
    const current = stats.get(group.questionId) ?? emptyGroups();
    const side = { count: group._count._all, lastAt: group._max.answeredAt };
    return stats.set(group.questionId, group.isCorrect ? { ...current, correct: side } : { ...current, incorrect: side });
  }, new Map<string, Groups>());

  return [...byQuestion].map(([questionId, groupsOfQuestion]) => toStat(questionId, groupsOfQuestion));
}

interface Side {
  count: number;
  lastAt: Date | null;
}

interface Groups {
  correct: Side;
  incorrect: Side;
}

function emptyGroups(): Groups {
  return { correct: { count: 0, lastAt: null }, incorrect: { count: 0, lastAt: null } };
}

function toStat(questionId: string, { correct, incorrect }: Groups): AttemptStat {
  const correctMs = correct.lastAt?.getTime() ?? Number.NEGATIVE_INFINITY;
  const incorrectMs = incorrect.lastAt?.getTime() ?? Number.NEGATIVE_INFINITY;
  // 同時刻なら誤答扱いにして、もう一度出す側に倒す。
  const isLastCorrect = correctMs > incorrectMs;
  return {
    questionId,
    correctCount: correct.count,
    incorrectCount: incorrect.count,
    lastAnsweredAt: new Date(Math.max(correctMs, incorrectMs)),
    isLastCorrect,
  };
}

export interface NewAttempt {
  questionId: string;
  dailySetId: string;
  answer: string;
  isCorrect: boolean;
}

/** "duplicate" は同じセットの同じ問題に解答済み（@@unique([dailySetId, questionId]) に衝突）。 */
export type CreateAttemptResult = "created" | "duplicate";

/** 一意制約違反の Prisma のエラーコード。 */
const UNIQUE_CONSTRAINT_VIOLATION = "P2002";

/**
 * 解答を記録する。
 *
 * ★ 呼ぶ前に、問題とセットがどちらも userId のものであり、セットに問題が含まれることを
 *   確認しておくこと。Attempt.userId と question.vocabulary.userId の一致は DB 制約では
 *   保証できない（doc/steps/07-study-screen.md の 2-2）。
 * ★ 重複は先に検索せず、一意制約に任せる。検索してから作る二段構えは同時送信で競合する。
 */
export async function createAttempt(
  db: PrismaClient,
  userId: string,
  attempt: NewAttempt,
): Promise<CreateAttemptResult> {
  try {
    await db.attempt.create({ data: { userId, ...attempt }, select: { id: true } });
    return "created";
  } catch (cause) {
    if (isUniqueConstraintViolation(cause)) return "duplicate";
    throw cause;
  }
}

function isUniqueConstraintViolation(cause: unknown): boolean {
  return cause instanceof Prisma.PrismaClientKnownRequestError && cause.code === UNIQUE_CONSTRAINT_VIOLATION;
}

export interface RecordedAttempt {
  answer: string;
  isCorrect: boolean;
}

/** セット内の、ある問題への解答。重複解答のときに最初の結果を返すために使う。 */
export async function findAttemptInDailySet(
  db: PrismaClient,
  userId: string,
  dailySetId: string,
  questionId: string,
): Promise<RecordedAttempt | null> {
  return db.attempt.findFirst({
    where: { userId, dailySetId, questionId },
    select: { answer: true, isCorrect: true },
  });
}

const HISTORY_SELECT = {
  id: true,
  answer: true,
  isCorrect: true,
  answeredAt: true,
  question: {
    select: { id: true, prompt: true, answer: true, vocabulary: { select: { id: true, word: true } } },
  },
} as const;

interface HistoryRow {
  id: string;
  answer: string;
  isCorrect: boolean;
  answeredAt: Date;
  question: { id: string; prompt: string; answer: string; vocabulary: { id: string; word: string } };
}

/**
 * 学習履歴（新しい順、ページング付き）。
 *
 * インデックス Attempt(userId, answeredAt) を使う。削除済みの単語の解答も履歴として残す
 * （論理削除にしている理由そのもの。必須ルール 9）。
 */
export async function listAttemptHistory(
  db: PrismaClient,
  userId: string,
  { limit, offset }: HistoryQuery,
): Promise<HistoryList> {
  const where = { userId };
  const [rows, total] = await Promise.all([
    db.attempt.findMany({
      where,
      // answeredAt が同時刻の行でも並びが揺れないよう id を第2キーにする。
      orderBy: [{ answeredAt: "desc" }, { id: "desc" }],
      take: limit,
      skip: offset,
      select: HISTORY_SELECT,
    }),
    db.attempt.count({ where }),
  ]);
  return { items: rows.map(toHistoryItem), total, limit, offset };
}

function toHistoryItem(row: HistoryRow): HistoryList["items"][number] {
  return {
    id: row.id,
    questionId: row.question.id,
    vocabularyId: row.question.vocabulary.id,
    word: row.question.vocabulary.word,
    prompt: row.question.prompt,
    answer: row.answer,
    correctAnswer: row.question.answer,
    isCorrect: row.isCorrect,
    answeredAt: row.answeredAt.toISOString(),
  };
}
