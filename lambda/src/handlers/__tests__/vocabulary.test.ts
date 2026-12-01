import type { LambdaFunctionURLResult } from "aws-lambda";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RequestContext } from "../../router.js";

/**
 * 単語帳 API のハンドラのテスト。
 * リポジトリは専用のテストがあるので差し替え、ここでは
 * 「userId を解決してから渡すこと」「入力検証」「404 の扱い」を確かめる。
 */

const mocks = vi.hoisted(() => ({
  getAuthenticatedUser: vi.fn(),
  listVocabularies: vi.fn(),
  getVocabulary: vi.fn(),
  createVocabulary: vi.fn(),
  updateVocabulary: vi.fn(),
  deleteVocabulary: vi.fn(),
}));

const DB = { fake: true };

vi.mock("../../lib/db.js", () => ({ getDb: async () => DB }));
vi.mock("../../lib/auth.js", () => ({ getAuthenticatedUser: mocks.getAuthenticatedUser }));
vi.mock("../../repositories/vocabulary.js", () => ({
  listVocabularies: mocks.listVocabularies,
  getVocabulary: mocks.getVocabulary,
  createVocabulary: mocks.createVocabulary,
  updateVocabulary: mocks.updateVocabulary,
  deleteVocabulary: mocks.deleteVocabulary,
}));

const handlers = await import("../vocabulary.js");

const USER_ID = "user-1";
const IDENTITY = { email: "learner@example.com" };

const VALID_BODY = {
  word: " run into ",
  wordType: "idiom",
  meaning: "偶然出会う",
  coreImage: "",
  examples: ["I ran into him."],
  source: "  ",
};

const VOCABULARY = {
  id: "v1",
  word: "run into",
  wordType: "idiom",
  meaning: "偶然出会う",
  coreImage: null,
  examples: ["I ran into him."],
  source: null,
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
};

function createContext(overrides: Partial<RequestContext> = {}): RequestContext {
  return {
    method: "GET",
    path: "/api/vocabulary",
    headers: {},
    params: {},
    query: {},
    body: undefined,
    identity: IDENTITY,
    ...overrides,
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

describe("handleListVocabularies", () => {
  it("lists the authenticated user's vocabularies with the parsed paging", async () => {
    // Arrange
    const list = { items: [VOCABULARY], total: 1, limit: 10, offset: 5 };
    mocks.listVocabularies.mockResolvedValue(list);

    // Act
    const result = parse(
      await handlers.handleListVocabularies(createContext({ query: { limit: "10", offset: "5" } })),
    );

    // Assert
    expect(mocks.getAuthenticatedUser).toHaveBeenCalledWith(DB, IDENTITY);
    expect(mocks.listVocabularies).toHaveBeenCalledWith(DB, USER_ID, { limit: 10, offset: 5 });
    expect(result).toEqual({ statusCode: 200, body: { ok: true, data: list } });
  });

  it("rejects a limit over the maximum with field errors", async () => {
    const result = parse(await handlers.handleListVocabularies(createContext({ query: { limit: "101" } })));

    expect(result.statusCode).toBe(400);
    expect(result.body.error.fields).toHaveProperty("limit");
    expect(mocks.listVocabularies).not.toHaveBeenCalled();
  });
});

describe("handleGetVocabulary", () => {
  it("returns the vocabulary scoped to the user", async () => {
    mocks.getVocabulary.mockResolvedValue(VOCABULARY);

    const result = parse(await handlers.handleGetVocabulary(createContext({ params: { id: "v1" } })));

    expect(mocks.getVocabulary).toHaveBeenCalledWith(DB, USER_ID, "v1");
    expect(result).toEqual({ statusCode: 200, body: { ok: true, data: VOCABULARY } });
  });

  it("returns 404 when it is not found", async () => {
    mocks.getVocabulary.mockResolvedValue(null);

    const result = parse(await handlers.handleGetVocabulary(createContext({ params: { id: "v1" } })));

    expect(result.statusCode).toBe(404);
  });
});

describe("handleCreateVocabulary", () => {
  it("creates a normalized vocabulary and returns 201", async () => {
    mocks.createVocabulary.mockResolvedValue(VOCABULARY);

    const result = parse(
      await handlers.handleCreateVocabulary(createContext({ method: "POST", body: JSON.stringify(VALID_BODY) })),
    );

    expect(mocks.createVocabulary).toHaveBeenCalledWith(DB, USER_ID, {
      word: "run into",
      wordType: "idiom",
      meaning: "偶然出会う",
      coreImage: null,
      examples: ["I ran into him."],
      source: null,
    });
    expect(result).toEqual({ statusCode: 201, body: { ok: true, data: VOCABULARY } });
  });

  it("returns 400 with field errors for an invalid input", async () => {
    const body = JSON.stringify({ ...VALID_BODY, word: "", wordType: "phrase" });

    const result = parse(await handlers.handleCreateVocabulary(createContext({ method: "POST", body })));

    expect(result.statusCode).toBe(400);
    expect(Object.keys(result.body.error.fields)).toEqual(expect.arrayContaining(["word", "wordType"]));
    expect(mocks.createVocabulary).not.toHaveBeenCalled();
  });

  it.each([
    ["a malformed JSON body", "{not json"],
    ["a missing body", undefined],
  ])("returns 400 for %s", async (_label, body) => {
    const result = parse(await handlers.handleCreateVocabulary(createContext({ method: "POST", body })));

    expect(result.statusCode).toBe(400);
    expect(result.body.ok).toBe(false);
    expect(mocks.createVocabulary).not.toHaveBeenCalled();
  });
});

describe("handleUpdateVocabulary", () => {
  it("updates the user's vocabulary", async () => {
    mocks.updateVocabulary.mockResolvedValue(VOCABULARY);

    const result = parse(
      await handlers.handleUpdateVocabulary(
        createContext({ method: "PUT", params: { id: "v1" }, body: JSON.stringify(VALID_BODY) }),
      ),
    );

    expect(mocks.updateVocabulary).toHaveBeenCalledWith(DB, USER_ID, "v1", expect.objectContaining({ word: "run into" }));
    expect(result.statusCode).toBe(200);
  });

  it("returns 404 when nothing was updated", async () => {
    mocks.updateVocabulary.mockResolvedValue(null);

    const result = parse(
      await handlers.handleUpdateVocabulary(
        createContext({ method: "PUT", params: { id: "v1" }, body: JSON.stringify(VALID_BODY) }),
      ),
    );

    expect(result.statusCode).toBe(404);
  });

  it("validates before touching the repository", async () => {
    const result = parse(
      await handlers.handleUpdateVocabulary(
        createContext({ method: "PUT", params: { id: "v1" }, body: JSON.stringify({ word: "x" }) }),
      ),
    );

    expect(result.statusCode).toBe(400);
    expect(mocks.updateVocabulary).not.toHaveBeenCalled();
  });
});

describe("handleDeleteVocabulary", () => {
  it("deletes the user's vocabulary", async () => {
    mocks.deleteVocabulary.mockResolvedValue(true);

    const result = parse(
      await handlers.handleDeleteVocabulary(createContext({ method: "DELETE", params: { id: "v1" } })),
    );

    expect(mocks.deleteVocabulary).toHaveBeenCalledWith(DB, USER_ID, "v1");
    expect(result).toEqual({ statusCode: 200, body: { ok: true, data: { id: "v1" } } });
  });

  it("returns 404 when nothing was deleted", async () => {
    mocks.deleteVocabulary.mockResolvedValue(false);

    const result = parse(
      await handlers.handleDeleteVocabulary(createContext({ method: "DELETE", params: { id: "v1" } })),
    );

    expect(result.statusCode).toBe(404);
  });
});
