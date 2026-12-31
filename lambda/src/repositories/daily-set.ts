import { z } from "zod";
import type { PrismaClient } from "../lib/db.js";

/**
 * DailySet のデータアクセス。セットの作成と進捗はステップ8で追加する。
 *
 * ★ dailySetId はクライアントから届く値。必ず userId で絞って所有者を確かめる（必須ルール 6）。
 */

export interface DailySetMembership {
  id: string;
  questionIds: string[];
}

/** 壊れた JSON カラムでも落とさない。読めない要素は捨て、全体が壊れていれば空とみなす。 */
const storedQuestionIdsSchema = z
  .array(z.unknown())
  .catch([])
  .transform((values) => values.filter((value): value is string => typeof value === "string"));

/** ユーザーのセットと、その問題 ID の一覧。別ユーザーのもの・存在しないものは null。 */
export async function getDailySet(
  db: PrismaClient,
  userId: string,
  id: string,
): Promise<DailySetMembership | null> {
  const row = await db.dailySet.findFirst({
    where: { id, userId },
    select: { id: true, questionIds: true },
  });
  if (!row) return null;
  return { id: row.id, questionIds: storedQuestionIdsSchema.parse(row.questionIds) };
}
