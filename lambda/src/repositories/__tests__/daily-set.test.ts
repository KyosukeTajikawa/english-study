import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "../../lib/db.js";
import { getDailySet } from "../daily-set.js";

const OWNER = "user-1";

function createDb(row: unknown) {
  const db = { dailySet: { findFirst: vi.fn(async () => row) } };
  return { db, client: db as unknown as PrismaClient };
}

describe("getDailySet", () => {
  it("looks the set up scoped to the user", async () => {
    // Arrange
    const { db, client } = createDb({ id: "set-1", questionIds: ["q-1", "q-2"] });

    // Act
    const result = await getDailySet(client, OWNER, "set-1");

    // Assert
    expect(result).toEqual({ id: "set-1", questionIds: ["q-1", "q-2"] });
    expect(db.dailySet.findFirst).toHaveBeenCalledWith({
      where: { id: "set-1", userId: OWNER },
      select: { id: true, questionIds: true },
    });
  });

  it("returns null when the set is not the user's or does not exist", async () => {
    const { client } = createDb(null);

    expect(await getDailySet(client, OWNER, "set-1")).toBeNull();
  });

  it("reads a broken questionIds column as an empty set instead of failing", async () => {
    const { client } = createDb({ id: "set-1", questionIds: { broken: true } });

    expect(await getDailySet(client, OWNER, "set-1")).toEqual({ id: "set-1", questionIds: [] });
  });

  it("drops non-string entries from questionIds", async () => {
    const { client } = createDb({ id: "set-1", questionIds: ["q-1", 2, null, "q-3"] });

    expect(await getDailySet(client, OWNER, "set-1")).toEqual({ id: "set-1", questionIds: ["q-1", "q-3"] });
  });
});
