import type { LambdaFunctionURLResult } from "aws-lambda";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RequestContext } from "../../router.js";

/** 学習履歴 API（GET /api/history）のテスト。 */

const mocks = vi.hoisted(() => ({
  getAuthenticatedUser: vi.fn(),
  listAttemptHistory: vi.fn(),
}));

const DB = { fake: true };

vi.mock("../../lib/db.js", () => ({ getDb: async () => DB }));
vi.mock("../../lib/auth.js", () => ({ getAuthenticatedUser: mocks.getAuthenticatedUser }));
vi.mock("../../repositories/attempt.js", () => ({ listAttemptHistory: mocks.listAttemptHistory }));

const { handleListHistory } = await import("../history.js");

const USER_ID = "user-1";
const IDENTITY = { email: "learner@example.com" };

function createContext(query: RequestContext["query"] = {}): RequestContext {
  return {
    method: "GET",
    path: "/api/history",
    headers: {},
    params: {},
    query,
    body: undefined,
    identity: IDENTITY,
  };
}

function parse(result: LambdaFunctionURLResult) {
  const structured = result as { statusCode: number; body: string };
  return { statusCode: structured.statusCode, body: JSON.parse(structured.body) };
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getAuthenticatedUser.mockResolvedValue({ userId: USER_ID, email: IDENTITY.email });
});

describe("handleListHistory", () => {
  it("lists the authenticated user's history with the parsed paging", async () => {
    // Arrange
    const history = { items: [], total: 0, limit: 10, offset: 30 };
    mocks.listAttemptHistory.mockResolvedValue(history);

    // Act
    const result = parse(await handleListHistory(createContext({ limit: "10", offset: "30" })));

    // Assert
    expect(mocks.getAuthenticatedUser).toHaveBeenCalledWith(DB, IDENTITY);
    expect(mocks.listAttemptHistory).toHaveBeenCalledWith(DB, USER_ID, { limit: 10, offset: 30 });
    expect(result).toEqual({ statusCode: 200, body: { ok: true, data: history } });
  });

  it("uses the default paging when none is given", async () => {
    mocks.listAttemptHistory.mockResolvedValue({ items: [], total: 0, limit: 20, offset: 0 });

    await handleListHistory(createContext());

    expect(mocks.listAttemptHistory).toHaveBeenCalledWith(DB, USER_ID, { limit: 20, offset: 0 });
  });

  it("rejects an invalid limit with field errors", async () => {
    const result = parse(await handleListHistory(createContext({ limit: "0" })));

    expect(result.statusCode).toBe(400);
    expect(result.body.error.fields).toHaveProperty("limit");
    expect(mocks.listAttemptHistory).not.toHaveBeenCalled();
  });
});
