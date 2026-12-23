import type { LambdaFunctionURLResult } from "aws-lambda";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RequestContext } from "../../router.js";

/**
 * 解答 API（POST /api/answer）のテスト。
 * リポジトリは専用のテストで userId スコープを確かめているので差し替え、
 * ここでは「所有者チェックの順序」「判定」「重複時の 409」を確かめる。
 * JWT なしの 401 は router.ts が全ルート共通で返す（router.test.ts で確認）。
 */

const mocks = vi.hoisted(() => ({
  getAuthenticatedUser: vi.fn(),
  getGradableQuestion: vi.fn(),
  getDailySet: vi.fn(),
  createAttempt: vi.fn(),
  findAttemptInDailySet: vi.fn(),
}));

const DB = { fake: true };

vi.mock("../../lib/db.js", () => ({ getDb: async () => DB }));
vi.mock("../../lib/auth.js", () => ({ getAuthenticatedUser: mocks.getAuthenticatedUser }));
vi.mock("../../repositories/question.js", () => ({ getGradableQuestion: mocks.getGradableQuestion }));
vi.mock("../../repositories/daily-set.js", () => ({ getDailySet: mocks.getDailySet }));
vi.mock("../../repositories/attempt.js", () => ({
  createAttempt: mocks.createAttempt,
  findAttemptInDailySet: mocks.findAttemptInDailySet,
}));

const { handleSubmitAnswer } = await import("../answer.js");

const USER_ID = "user-1";
const IDENTITY = { email: "learner@example.com" };

const QUESTION = { id: "q-1", answer: "ran into", explanation: "run into は「偶然出会う」。" };
const DAILY_SET = { id: "set-1", questionIds: ["q-0", "q-1"] };
const VALID_BODY = { questionId: "q-1", dailySetId: "set-1", answer: " Ran Into " };

function createContext(body: unknown = VALID_BODY): RequestContext {
  return {
    method: "POST",
    path: "/api/answer",
    headers: {},
    params: {},
    query: {},
    body: typeof body === "string" ? body : JSON.stringify(body),
    identity: IDENTITY,
  };
}

function parse(result: LambdaFunctionURLResult) {
  const structured = result as { statusCode: number; body: string };
  return { statusCode: structured.statusCode, body: JSON.parse(structured.body) };
}

async function submit(body?: unknown) {
  return parse(await handleSubmitAnswer(createContext(body)));
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getAuthenticatedUser.mockResolvedValue({ userId: USER_ID, email: IDENTITY.email });
  mocks.getGradableQuestion.mockResolvedValue(QUESTION);
  mocks.getDailySet.mockResolvedValue(DAILY_SET);
  mocks.createAttempt.mockResolvedValue("created");
});

describe("handleSubmitAnswer: success", () => {
  it("grades the answer, records the attempt and returns the result with 201", async () => {
    // Act
    const result = await submit();

    // Assert
    expect(mocks.getAuthenticatedUser).toHaveBeenCalledWith(DB, IDENTITY);
    expect(mocks.getGradableQuestion).toHaveBeenCalledWith(DB, USER_ID, "q-1");
    expect(mocks.getDailySet).toHaveBeenCalledWith(DB, USER_ID, "set-1");
    expect(mocks.createAttempt).toHaveBeenCalledWith(DB, USER_ID, {
      questionId: "q-1",
      dailySetId: "set-1",
      answer: "Ran Into",
      isCorrect: true,
    });
    expect(result).toEqual({
      statusCode: 201,
      body: {
        ok: true,
        data: {
          isCorrect: true,
          correctAnswer: "ran into",
          explanation: QUESTION.explanation,
          isAlreadyAnswered: false,
        },
      },
    });
  });

  it("records an incorrect answer and still returns the correct answer and explanation", async () => {
    const result = await submit({ ...VALID_BODY, answer: "ran out" });

    expect(mocks.createAttempt).toHaveBeenCalledWith(DB, USER_ID, expect.objectContaining({ isCorrect: false }));
    expect(result.body.data).toEqual({
      isCorrect: false,
      correctAnswer: "ran into",
      explanation: QUESTION.explanation,
      isAlreadyAnswered: false,
    });
  });
});

describe("handleSubmitAnswer: ownership", () => {
  it("cannot answer another user's question (404, nothing recorded)", async () => {
    // Arrange: userId スコープで引くと見つからない
    mocks.getGradableQuestion.mockResolvedValue(null);

    // Act
    const result = await submit();

    // Assert
    expect(result.statusCode).toBe(404);
    expect(mocks.createAttempt).not.toHaveBeenCalled();
  });

  it("returns 404 for a questionId that does not exist", async () => {
    mocks.getGradableQuestion.mockResolvedValue(null);

    const result = await submit({ ...VALID_BODY, questionId: "missing" });

    expect(result.statusCode).toBe(404);
    expect(mocks.getGradableQuestion).toHaveBeenCalledWith(DB, USER_ID, "missing");
  });

  it("cannot use another user's dailySetId (404, nothing recorded)", async () => {
    mocks.getDailySet.mockResolvedValue(null);

    const result = await submit();

    expect(result.statusCode).toBe(404);
    expect(mocks.createAttempt).not.toHaveBeenCalled();
  });

  it("cannot answer a question that is not in the daily set (403, nothing recorded)", async () => {
    mocks.getDailySet.mockResolvedValue({ id: "set-1", questionIds: ["q-0", "q-2"] });

    const result = await submit();

    expect(result.statusCode).toBe(403);
    expect(mocks.createAttempt).not.toHaveBeenCalled();
  });
});

describe("handleSubmitAnswer: duplicate", () => {
  it("returns 409 with the first result and does not add an attempt", async () => {
    // Arrange: 1回目は誤答で記録済み。2回目は正解を送ってくる
    mocks.createAttempt.mockResolvedValue("duplicate");
    mocks.findAttemptInDailySet.mockResolvedValue({ answer: "ran out", isCorrect: false });

    // Act
    const result = await submit({ ...VALID_BODY, answer: "ran into" });

    // Assert
    expect(mocks.findAttemptInDailySet).toHaveBeenCalledWith(DB, USER_ID, "set-1", "q-1");
    expect(mocks.createAttempt).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      statusCode: 409,
      body: {
        ok: true,
        data: {
          isCorrect: false,
          correctAnswer: "ran into",
          explanation: QUESTION.explanation,
          isAlreadyAnswered: true,
        },
      },
    });
  });

  it("throws when the conflicting attempt cannot be found (router turns it into 500)", async () => {
    mocks.createAttempt.mockResolvedValue("duplicate");
    mocks.findAttemptInDailySet.mockResolvedValue(null);

    await expect(handleSubmitAnswer(createContext())).rejects.toThrow();
  });
});

describe("handleSubmitAnswer: validation", () => {
  it.each([
    ["dailySetId is missing", { questionId: "q-1", answer: "ran into" }, "dailySetId"],
    ["questionId is missing", { dailySetId: "set-1", answer: "ran into" }, "questionId"],
    ["the answer is blank", { ...VALID_BODY, answer: "  " }, "answer"],
  ])("returns 400 when %s", async (_label, body, field) => {
    const result = await submit(body);

    expect(result.statusCode).toBe(400);
    expect(result.body.error.fields).toHaveProperty(field);
    expect(mocks.getGradableQuestion).not.toHaveBeenCalled();
  });

  it("returns 400 for a body that is not JSON", async () => {
    const result = await submit("{not json");

    expect(result.statusCode).toBe(400);
  });
});
