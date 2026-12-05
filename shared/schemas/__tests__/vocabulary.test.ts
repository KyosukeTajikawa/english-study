import { describe, expect, it } from "vitest";
import {
  EXAMPLE_MAX_LENGTH,
  EXAMPLES_MAX_COUNT,
  LIST_LIMIT_MAX,
  MEANING_MAX_LENGTH,
  WORD_MAX_LENGTH,
  storedVocabularySchema,
  vocabularyInputSchema,
  vocabularyListQuerySchema,
} from "../vocabulary";

const VALID_INPUT = {
  word: "run into",
  wordType: "idiom",
  meaning: "偶然出会う",
  coreImage: "進む途中で突き当たる",
  examples: ["I ran into an old friend."],
  source: "映画",
} as const;

function fieldErrors(input: unknown): Record<string, unknown> {
  const result = vocabularyInputSchema.safeParse(input);
  if (result.success) return {};
  return Object.fromEntries(result.error.issues.map((issue) => [String(issue.path[0]), issue.message]));
}

describe("vocabularyInputSchema: word", () => {
  it("accepts a valid input and trims surrounding whitespace", () => {
    // Act
    const parsed = vocabularyInputSchema.parse({ ...VALID_INPUT, word: "  run into  " });

    // Assert
    expect(parsed.word).toBe("run into");
  });

  it("rejects an empty word", () => {
    expect(fieldErrors({ ...VALID_INPUT, word: "" })).toHaveProperty("word");
  });

  it("rejects a whitespace-only word", () => {
    expect(fieldErrors({ ...VALID_INPUT, word: "   " })).toHaveProperty("word");
  });

  it("accepts a word at the maximum length", () => {
    const word = "a".repeat(WORD_MAX_LENGTH);

    expect(vocabularyInputSchema.parse({ ...VALID_INPUT, word }).word).toBe(word);
  });

  it("rejects a word one character over the maximum", () => {
    expect(fieldErrors({ ...VALID_INPUT, word: "a".repeat(WORD_MAX_LENGTH + 1) })).toHaveProperty("word");
  });
});

describe("vocabularyInputSchema: wordType and meaning", () => {
  it("rejects an unknown wordType", () => {
    expect(fieldErrors({ ...VALID_INPUT, wordType: "phrase" })).toHaveProperty("wordType");
  });

  it("rejects an empty meaning", () => {
    expect(fieldErrors({ ...VALID_INPUT, meaning: " " })).toHaveProperty("meaning");
  });

  it("accepts a meaning at the maximum and rejects one over it", () => {
    expect(vocabularyInputSchema.safeParse({ ...VALID_INPUT, meaning: "あ".repeat(MEANING_MAX_LENGTH) }).success).toBe(
      true,
    );
    expect(fieldErrors({ ...VALID_INPUT, meaning: "あ".repeat(MEANING_MAX_LENGTH + 1) })).toHaveProperty("meaning");
  });
});

describe("vocabularyInputSchema: optional text", () => {
  it.each([
    ["an empty string", ""],
    ["whitespace only", "   "],
    ["null", null],
    ["undefined", undefined],
  ])("normalizes coreImage and source given as %s to null", (_label, value) => {
    // Act
    const parsed = vocabularyInputSchema.parse({ ...VALID_INPUT, coreImage: value, source: value });

    // Assert
    expect(parsed.coreImage).toBeNull();
    expect(parsed.source).toBeNull();
  });

  it("rejects a source over 200 characters", () => {
    expect(fieldErrors({ ...VALID_INPUT, source: "a".repeat(201) })).toHaveProperty("source");
  });

  it("rejects a coreImage over 500 characters", () => {
    expect(fieldErrors({ ...VALID_INPUT, coreImage: "a".repeat(501) })).toHaveProperty("coreImage");
  });
});

describe("vocabularyInputSchema: examples", () => {
  it("defaults to an empty list", () => {
    const withoutExamples = { ...VALID_INPUT, examples: undefined };

    expect(vocabularyInputSchema.parse(withoutExamples).examples).toEqual([]);
  });

  it("accepts the maximum number of examples", () => {
    const examples = Array.from({ length: EXAMPLES_MAX_COUNT }, (_, index) => `Example ${index}.`);

    expect(vocabularyInputSchema.parse({ ...VALID_INPUT, examples }).examples).toHaveLength(EXAMPLES_MAX_COUNT);
  });

  it("rejects six examples", () => {
    const examples = Array.from({ length: EXAMPLES_MAX_COUNT + 1 }, (_, index) => `Example ${index}.`);

    expect(fieldErrors({ ...VALID_INPUT, examples })).toHaveProperty("examples");
  });

  it("rejects a blank example", () => {
    expect(fieldErrors({ ...VALID_INPUT, examples: ["  "] })).toHaveProperty("examples");
  });

  it("rejects an example over the maximum length", () => {
    expect(fieldErrors({ ...VALID_INPUT, examples: ["a".repeat(EXAMPLE_MAX_LENGTH + 1)] })).toHaveProperty(
      "examples",
    );
  });
});

describe("vocabularyListQuerySchema", () => {
  it("applies defaults when the query is empty", () => {
    expect(vocabularyListQuerySchema.parse({})).toEqual({ limit: 20, offset: 0 });
  });

  it("coerces query strings to numbers", () => {
    expect(vocabularyListQuerySchema.parse({ limit: "50", offset: "100" })).toEqual({ limit: 50, offset: 100 });
  });

  it("accepts the maximum limit", () => {
    expect(vocabularyListQuerySchema.parse({ limit: String(LIST_LIMIT_MAX) }).limit).toBe(LIST_LIMIT_MAX);
  });

  it.each([String(LIST_LIMIT_MAX + 1), "0", "-1", "1.5", "abc"])("rejects limit=%s", (limit) => {
    expect(vocabularyListQuerySchema.safeParse({ limit }).success).toBe(false);
  });

  it("rejects a negative offset", () => {
    expect(vocabularyListQuerySchema.safeParse({ offset: "-1" }).success).toBe(false);
  });
});

describe("storedVocabularySchema", () => {
  const row = {
    id: "v1",
    word: "meticulous",
    wordType: "word",
    meaning: "きわめて慎重な",
    coreImage: null,
    examples: ["She is meticulous."],
    source: null,
    createdAt: new Date("2026-11-01T00:00:00.000Z"),
    updatedAt: new Date("2026-11-02T00:00:00.000Z"),
    userId: "user-1",
    deletedAt: null,
  };

  it("serializes dates and drops internal columns", () => {
    expect(storedVocabularySchema.parse(row)).toEqual({
      id: "v1",
      word: "meticulous",
      wordType: "word",
      meaning: "きわめて慎重な",
      coreImage: null,
      examples: ["She is meticulous."],
      source: null,
      createdAt: "2026-11-01T00:00:00.000Z",
      updatedAt: "2026-11-02T00:00:00.000Z",
    });
  });

  it("falls back to an empty list when the stored examples are broken", () => {
    expect(storedVocabularySchema.parse({ ...row, examples: "not-an-array" }).examples).toEqual([]);
  });

  it("drops non-string entries from the stored examples", () => {
    expect(storedVocabularySchema.parse({ ...row, examples: ["ok", 1, { en: "x" }] }).examples).toEqual(["ok"]);
  });

  it("falls back to word for an unknown stored wordType", () => {
    expect(storedVocabularySchema.parse({ ...row, wordType: "unknown" }).wordType).toBe("word");
  });
});
