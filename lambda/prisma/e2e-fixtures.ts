import type { PrismaClient } from "../src/lib/db.js";
import { SEED_QUESTION_IDS } from "./seed.js";

/**
 * E2E 用の固定データ。reset-test-db.ts がシードの後に投入する（テスト用 DB のみ。本番には入れない）。
 *
 * ステップ7には復習セットを作る API が無い（ステップ8の handlers/review.ts で作る）。
 * そこで、シードの問題をすべて含む復習セットを固定 ID で用意し、E2E が本物の
 * POST /api/answer で解答 → 履歴に出ることを確かめられるようにする。
 *
 * ★ date は過去の固定日にする。今日の日付にすると、ステップ8の
 *   「同日に同じセットが返る」テストが、このセットを拾って結果を変えてしまう。
 * ★ ID は e2e/history.spec.ts と揃えること。
 */
export const E2E_DAILY_SET_ID = "e2e-daily-set";
const E2E_DAILY_SET_DATE = "2000-01-01";

export async function seedE2eFixtures(db: PrismaClient, email: string): Promise<void> {
  const user = await db.user.findUniqueOrThrow({ where: { email }, select: { id: true } });
  const data = { userId: user.id, date: E2E_DAILY_SET_DATE, questionIds: [...SEED_QUESTION_IDS] };
  await db.dailySet.upsert({ where: { id: E2E_DAILY_SET_ID }, update: data, create: { id: E2E_DAILY_SET_ID, ...data } });
  console.log(`e2e fixtures: dailySet=${E2E_DAILY_SET_ID}, questions=${SEED_QUESTION_IDS.length}`);
}
