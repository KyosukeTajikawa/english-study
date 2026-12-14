import { randomUUID } from "node:crypto";
import type { PrismaClient } from "../db.js";
import { GEMINI_BUDGET_BUCKET, GEMINI_DAILY_CALL_LIMIT, GEMINI_GLOBAL_DAILY_LIMIT } from "../constants.js";

/**
 * Gemini 呼び出しの日次上限（簡易サーキットブレーカー。doc/steps/06-question-engine.md の 1-2）。
 *
 * 上限は2種類。ユーザー単位（RateLimit）と、アプリ全体（GlobalRateLimit）。
 * Gemini の無料枠は API キー単位の共有リソースなので、ユーザー単位だけでは人数分すり抜ける。
 *
 * ★ カウンタは INSERT ... ON CONFLICT DO UPDATE で原子的に増やし、増やした後の値で判定する。
 *   「読む → 比べる → 書く」では同時実行ですり抜ける。
 * ★ HTTP 経路と夜間バッチ経路の両方がここを通ること。バッチだけ素通しにすると全体上限の意味がなくなる。
 * ★ 窓は UTC の日付で区切る。上限超過は呼び出し側がフォールバックとして扱う（エラーにしない）。
 */

/** Gemini を1回呼ぶ枠を確保する。上限を超えていれば false。 */
export async function tryConsumeGeminiBudget(db: PrismaClient, userId: string, now: Date): Promise<boolean> {
  const windowStart = startOfUtcDay(now);

  // ユーザー単位を先に見る。超えていれば全体のカウンタは消費しない。
  const userCount = await incrementUserCounter(db, userId, windowStart);
  if (userCount > GEMINI_DAILY_CALL_LIMIT) return false;

  // ★ 全体が上限を超えた場合、ユーザー側のカウンタは1つ多く進んだままになる。
  //   拒否された呼び出しも「試みた回数」として数える扱いで、実害はない。
  const globalCount = await incrementGlobalCounter(db, windowStart);
  return globalCount <= GEMINI_GLOBAL_DAILY_LIMIT;
}

async function incrementUserCounter(db: PrismaClient, userId: string, windowStart: Date): Promise<number> {
  const rows = await db.$queryRaw<Array<{ count: number }>>`
    INSERT INTO "RateLimit" ("id", "userId", "bucket", "windowStart", "count")
    VALUES (${randomUUID()}, ${userId}, ${GEMINI_BUDGET_BUCKET}, ${windowStart}, 1)
    ON CONFLICT ("userId", "bucket", "windowStart")
    DO UPDATE SET "count" = "RateLimit"."count" + 1
    RETURNING "count"
  `;
  return readCount(rows);
}

async function incrementGlobalCounter(db: PrismaClient, windowStart: Date): Promise<number> {
  const rows = await db.$queryRaw<Array<{ count: number }>>`
    INSERT INTO "GlobalRateLimit" ("id", "bucket", "windowStart", "count")
    VALUES (${randomUUID()}, ${GEMINI_BUDGET_BUCKET}, ${windowStart}, 1)
    ON CONFLICT ("bucket", "windowStart")
    DO UPDATE SET "count" = "GlobalRateLimit"."count" + 1
    RETURNING "count"
  `;
  return readCount(rows);
}

/** RETURNING は必ず1行返る。返らなければ DB の異常なので止める（素通しにしない）。 */
function readCount(rows: ReadonlyArray<{ count: number }>): number {
  const count = rows[0]?.count;
  if (typeof count !== "number") {
    throw new Error("rate limit counter returned no row");
  }
  return count;
}

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}
