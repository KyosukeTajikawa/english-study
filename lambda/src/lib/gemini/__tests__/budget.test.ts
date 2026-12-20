import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "../../db.js";
import { GEMINI_BUDGET_BUCKET, GEMINI_DAILY_CALL_LIMIT, GEMINI_GLOBAL_DAILY_LIMIT } from "../../constants.js";
import { tryConsumeGeminiBudget } from "../budget.js";

const USER = "user-1";
const NOW = new Date("2026-12-14T15:30:00.000Z");
const TODAY_UTC = new Date("2026-12-14T00:00:00.000Z");

/** $queryRaw をタグ付きテンプレートとして受け、呼ばれた SQL と値を記録する。 */
function createDb(counts: readonly number[]) {
  const calls: Array<{ sql: string; values: unknown[] }> = [];
  const queryRaw = vi.fn(async (strings: TemplateStringsArray, ...values: unknown[]) => {
    calls.push({ sql: strings.join("?"), values });
    return [{ count: counts[calls.length - 1] }];
  });
  return { db: { $queryRaw: queryRaw } as unknown as PrismaClient, calls };
}

describe("tryConsumeGeminiBudget", () => {
  it("allows the call while both the user and global counters are within their limits", async () => {
    // Arrange
    const { db, calls } = createDb([GEMINI_DAILY_CALL_LIMIT, GEMINI_GLOBAL_DAILY_LIMIT]);

    // Act
    const allowed = await tryConsumeGeminiBudget(db, USER, NOW);

    // Assert
    expect(allowed).toBe(true);
    expect(calls).toHaveLength(2);
  });

  it("increments the user's counter atomically for today's UTC window", async () => {
    const { db, calls } = createDb([1, 1]);

    await tryConsumeGeminiBudget(db, USER, NOW);

    expect(calls[0]?.sql).toContain('INSERT INTO "RateLimit"');
    expect(calls[0]?.sql).toContain("ON CONFLICT");
    expect(calls[0]?.values).toEqual(expect.arrayContaining([USER, GEMINI_BUDGET_BUCKET, TODAY_UTC]));
  });

  it("increments the global counter atomically for today's UTC window", async () => {
    const { db, calls } = createDb([1, 1]);

    await tryConsumeGeminiBudget(db, USER, NOW);

    expect(calls[1]?.sql).toContain('INSERT INTO "GlobalRateLimit"');
    expect(calls[1]?.sql).toContain("ON CONFLICT");
    expect(calls[1]?.values).toEqual(expect.arrayContaining([GEMINI_BUDGET_BUCKET, TODAY_UTC]));
    expect(calls[1]?.values).not.toContain(USER);
  });

  it("refuses once the user's daily limit is exceeded, without touching the global counter", async () => {
    const { db, calls } = createDb([GEMINI_DAILY_CALL_LIMIT + 1]);

    const allowed = await tryConsumeGeminiBudget(db, USER, NOW);

    expect(allowed).toBe(false);
    expect(calls).toHaveLength(1);
  });

  it("refuses once the global daily limit is exceeded", async () => {
    const { db } = createDb([1, GEMINI_GLOBAL_DAILY_LIMIT + 1]);

    expect(await tryConsumeGeminiBudget(db, USER, NOW)).toBe(false);
  });

  it("throws instead of allowing the call when the counter returns no row", async () => {
    const db = { $queryRaw: vi.fn().mockResolvedValue([]) } as unknown as PrismaClient;

    await expect(tryConsumeGeminiBudget(db, USER, NOW)).rejects.toThrow("returned no row");
  });

  it("propagates database errors instead of silently allowing the call", async () => {
    const db = { $queryRaw: vi.fn().mockRejectedValue(new Error("connection lost")) } as unknown as PrismaClient;

    await expect(tryConsumeGeminiBudget(db, USER, NOW)).rejects.toThrow("connection lost");
  });
});
