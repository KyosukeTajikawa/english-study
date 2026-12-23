import { describe, expect, it, vi } from "vitest";
import { Prisma } from "../../generated/prisma/client.js";
import type { PrismaClient } from "../../lib/db.js";
import { createAttempt, findAttemptInDailySet, listAttemptHistory } from "../attempt.js";

/**
 * 解答の記録と履歴（ステップ7）のテスト。集計（listAttemptStats）は attempt.test.ts。
 */

const OWNER = "user-1";
const ANSWERED_AT = new Date("2026-12-20T09:00:00.000Z");

const NEW_ATTEMPT = { questionId: "q-1", dailySetId: "set-1", answer: "run into", isCorrect: true };

function uniqueViolation(): Error {
  return new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
    code: "P2002",
    clientVersion: "7.10.0",
  });
}

function createDb({ create = vi.fn(async () => ({ id: "a-1" })), rows = [] as unknown[], total = 0 } = {}) {
  const db = {
    attempt: {
      create,
      findFirst: vi.fn(async () => rows[0] ?? null),
      findMany: vi.fn(async () => rows),
      count: vi.fn(async () => total),
    },
  };
  return { db, client: db as unknown as PrismaClient };
}

describe("createAttempt", () => {
  it("records the attempt for the user", async () => {
    // Arrange
    const { db, client } = createDb();

    // Act
    const result = await createAttempt(client, OWNER, NEW_ATTEMPT);

    // Assert
    expect(result).toBe("created");
    expect(db.attempt.create).toHaveBeenCalledWith({
      data: { userId: OWNER, ...NEW_ATTEMPT },
      select: { id: true },
    });
  });

  it("reports a duplicate instead of throwing on the (dailySetId, questionId) unique constraint", async () => {
    const create = vi.fn(async () => {
      throw uniqueViolation();
    });
    const { client } = createDb({ create });

    expect(await createAttempt(client, OWNER, NEW_ATTEMPT)).toBe("duplicate");
  });

  it("rethrows other database errors", async () => {
    const failure = new Prisma.PrismaClientKnownRequestError("Foreign key constraint failed", {
      code: "P2003",
      clientVersion: "7.10.0",
    });
    const create = vi.fn(async () => {
      throw failure;
    });
    const { client } = createDb({ create });

    await expect(createAttempt(client, OWNER, NEW_ATTEMPT)).rejects.toBe(failure);
  });
});

describe("findAttemptInDailySet", () => {
  it("finds the recorded attempt scoped to the user", async () => {
    const { db, client } = createDb({ rows: [{ answer: "run into", isCorrect: false }] });

    const result = await findAttemptInDailySet(client, OWNER, "set-1", "q-1");

    expect(result).toEqual({ answer: "run into", isCorrect: false });
    expect(db.attempt.findFirst).toHaveBeenCalledWith({
      where: { userId: OWNER, dailySetId: "set-1", questionId: "q-1" },
      select: { answer: true, isCorrect: true },
    });
  });

  it("returns null when there is none", async () => {
    const { client } = createDb();

    expect(await findAttemptInDailySet(client, OWNER, "set-1", "q-1")).toBeNull();
  });
});

describe("listAttemptHistory", () => {
  const ROW = {
    id: "a-1",
    answer: "run out",
    isCorrect: false,
    answeredAt: ANSWERED_AT,
    question: {
      id: "q-1",
      prompt: "I ___ an old friend.",
      answer: "ran into",
      vocabulary: { id: "v-1", word: "run into" },
    },
  };

  it("lists the user's attempts newest first with paging and the total", async () => {
    // Arrange
    const { db, client } = createDb({ rows: [ROW], total: 21 });

    // Act
    const result = await listAttemptHistory(client, OWNER, { limit: 20, offset: 20 });

    // Assert
    expect(db.attempt.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: OWNER },
        orderBy: [{ answeredAt: "desc" }, { id: "desc" }],
        take: 20,
        skip: 20,
      }),
    );
    expect(db.attempt.count).toHaveBeenCalledWith({ where: { userId: OWNER } });
    expect(result).toEqual({
      items: [
        {
          id: "a-1",
          questionId: "q-1",
          vocabularyId: "v-1",
          word: "run into",
          prompt: "I ___ an old friend.",
          answer: "run out",
          correctAnswer: "ran into",
          isCorrect: false,
          answeredAt: "2026-12-20T09:00:00.000Z",
        },
      ],
      total: 21,
      limit: 20,
      offset: 20,
    });
  });

  it("selects only the columns the history needs (no explanation)", async () => {
    const { db, client } = createDb();

    await listAttemptHistory(client, OWNER, { limit: 20, offset: 0 });

    expect(db.attempt.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        select: {
          id: true,
          answer: true,
          isCorrect: true,
          answeredAt: true,
          question: {
            select: { id: true, prompt: true, answer: true, vocabulary: { select: { id: true, word: true } } },
          },
        },
      }),
    );
  });
});
