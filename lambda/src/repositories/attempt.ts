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
