import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "../../lib/db.js";
import { listAttemptStats } from "../attempt.js";

const OWNER = "user-1";
const EARLIER = new Date("2026-12-10T00:00:00.000Z");
const LATER = new Date("2026-12-15T00:00:00.000Z");

interface GroupRow {
  questionId: string;
  isCorrect: boolean;
  _count: { _all: number };
  _max: { answeredAt: Date | null };
}

function createDb(rows: GroupRow[] = []) {
  const db = { attempt: { groupBy: vi.fn(async () => rows) } };
  return { db, client: db as unknown as PrismaClient };
}

function row(questionId: string, isCorrect: boolean, count: number, answeredAt: Date): GroupRow {
  return { questionId, isCorrect, _count: { _all: count }, _max: { answeredAt } };
}

describe("listAttemptStats", () => {
  it("aggregates in the database, scoped to the user and the given questions", async () => {
    // Arrange
    const { db, client } = createDb();

    // Act
    await listAttemptStats(client, OWNER, ["q-1", "q-2"]);

    // Assert
    expect(db.attempt.groupBy).toHaveBeenCalledWith({
      by: ["questionId", "isCorrect"],
      where: { userId: OWNER, questionId: { in: ["q-1", "q-2"] } },
      _count: { _all: true },
      _max: { answeredAt: true },
    });
  });

  it("does not query when there are no questions", async () => {
    const { db, client } = createDb();

    const result = await listAttemptStats(client, OWNER, []);

    expect(result).toEqual([]);
    expect(db.attempt.groupBy).not.toHaveBeenCalled();
  });

  it("combines correct and incorrect groups and takes the later one as the last result", async () => {
    const { client } = createDb([
      row("q-1", true, 3, EARLIER),
      row("q-1", false, 1, LATER),
      row("q-2", true, 2, LATER),
      row("q-2", false, 4, EARLIER),
    ]);

    const result = await listAttemptStats(client, OWNER, ["q-1", "q-2"]);

    expect(result).toEqual([
      { questionId: "q-1", correctCount: 3, incorrectCount: 1, lastAnsweredAt: LATER, isLastCorrect: false },
      { questionId: "q-2", correctCount: 2, incorrectCount: 4, lastAnsweredAt: LATER, isLastCorrect: true },
    ]);
  });

  it("handles questions answered only correctly or only incorrectly", async () => {
    const { client } = createDb([row("q-1", true, 2, EARLIER), row("q-2", false, 1, LATER)]);

    const result = await listAttemptStats(client, OWNER, ["q-1", "q-2"]);

    expect(result).toEqual([
      { questionId: "q-1", correctCount: 2, incorrectCount: 0, lastAnsweredAt: EARLIER, isLastCorrect: true },
      { questionId: "q-2", correctCount: 0, incorrectCount: 1, lastAnsweredAt: LATER, isLastCorrect: false },
    ]);
  });

  it("treats a tie in the last answer time as incorrect so the question is asked again", async () => {
    const { client } = createDb([row("q-1", true, 1, LATER), row("q-1", false, 1, LATER)]);

    const [result] = await listAttemptStats(client, OWNER, ["q-1"]);

    expect(result?.isLastCorrect).toBe(false);
  });
});
