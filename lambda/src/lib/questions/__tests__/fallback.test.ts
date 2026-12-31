import { describe, expect, it } from "vitest";
import { MAX_GENERATION_FAILURES, MAX_QUESTIONS_PER_VOCABULARY_PER_SET } from "../../constants.js";
import { planFallbackGeneration } from "../fallback.js";

function pool(counts: Record<string, number>) {
  return Object.entries(counts).flatMap(([vocabularyId, count]) =>
    Array.from({ length: count }, () => ({ vocabularyId })),
  );
}

function vocabularies(ids: readonly string[], generationFailCount = 0) {
  return ids.map((id) => ({ id, generationFailCount }));
}

describe("planFallbackGeneration", () => {
  it("plans no generation when the saved questions are enough (Gemini is not called)", () => {
    // Arrange: 5単語 × 2問 = 10問ぶん出せる
    const ids = ["a", "b", "c", "d", "e"];

    // Act
    const plan = planFallbackGeneration({
      pool: pool(Object.fromEntries(ids.map((id) => [id, 3]))),
      vocabularies: vocabularies(ids),
      count: 10,
    });

    // Assert
    expect(plan).toEqual([]);
  });

  it("counts at most the per-set limit from each vocabulary as available", () => {
    // 1単語に10問あっても、1セットで出せるのは上限まで
    const plan = planFallbackGeneration({
      pool: pool({ a: 10 }),
      vocabularies: vocabularies(["a", "b"]),
      count: 4,
    });

    expect(plan).toEqual([{ vocabularyId: "b", count: MAX_QUESTIONS_PER_VOCABULARY_PER_SET }]);
  });

  it("generates only the shortfall, starting from vocabularies with no questions", () => {
    const plan = planFallbackGeneration({
      pool: pool({ a: 1, b: 2 }),
      vocabularies: vocabularies(["a", "b", "c"]),
      count: 4,
    });

    // 出せるのは a:1 + b:2 = 3問。不足は1問。問題が0件の c を先に補う
    expect(plan).toEqual([{ vocabularyId: "c", count: 1 }]);
  });

  it("generates for every vocabulary when nothing has been generated yet (first day)", () => {
    const plan = planFallbackGeneration({
      pool: [],
      vocabularies: vocabularies(["a", "b"]),
      count: 10,
    });

    expect(plan).toEqual([
      { vocabularyId: "a", count: MAX_QUESTIONS_PER_VOCABULARY_PER_SET },
      { vocabularyId: "b", count: MAX_QUESTIONS_PER_VOCABULARY_PER_SET },
    ]);
  });

  it(`skips vocabularies that failed ${MAX_GENERATION_FAILURES} times`, () => {
    const plan = planFallbackGeneration({
      pool: [],
      vocabularies: [
        { id: "broken", generationFailCount: MAX_GENERATION_FAILURES },
        { id: "healthy", generationFailCount: MAX_GENERATION_FAILURES - 1 },
      ],
      count: 10,
    });

    expect(plan).toEqual([{ vocabularyId: "healthy", count: MAX_QUESTIONS_PER_VOCABULARY_PER_SET }]);
  });

  it("plans nothing when there are no vocabularies", () => {
    expect(planFallbackGeneration({ pool: [], vocabularies: [], count: 10 })).toEqual([]);
  });

  it("ignores questions of vocabularies that are not in the list (e.g. deleted)", () => {
    const plan = planFallbackGeneration({
      pool: pool({ deleted: 5 }),
      vocabularies: vocabularies(["a"]),
      count: 2,
    });

    expect(plan).toEqual([{ vocabularyId: "a", count: 2 }]);
  });
});
