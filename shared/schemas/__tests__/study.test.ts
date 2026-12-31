import { describe, expect, expectTypeOf, it } from "vitest";
import {
  ANSWER_MAX_LENGTH,
  answerInputSchema,
  historyQuerySchema,
  questionForClientSchema,
  type QuestionForClient,
} from "../study";

const VALID_INPUT = { questionId: "q-1", dailySetId: "set-1", answer: " run into " };

describe("answerInputSchema", () => {
  it("accepts a valid input and trims the answer", () => {
    // Act
    const result = answerInputSchema.parse(VALID_INPUT);

    // Assert
    expect(result).toEqual({ questionId: "q-1", dailySetId: "set-1", answer: "run into" });
  });

  it.each(["questionId", "dailySetId", "answer"] as const)("requires %s", (key) => {
    const input = { ...VALID_INPUT, [key]: undefined };

    const result = answerInputSchema.safeParse(input);

    expect(result.success).toBe(false);
  });

  it.each(["questionId", "dailySetId"] as const)("rejects an empty %s", (key) => {
    expect(answerInputSchema.safeParse({ ...VALID_INPUT, [key]: "" }).success).toBe(false);
  });

  it("rejects an unselected (blank) answer", () => {
    expect(answerInputSchema.safeParse({ ...VALID_INPUT, answer: "   " }).success).toBe(false);
  });

  it("rejects an answer over the maximum length", () => {
    const answer = "a".repeat(ANSWER_MAX_LENGTH + 1);

    expect(answerInputSchema.safeParse({ ...VALID_INPUT, answer }).success).toBe(false);
  });
});

describe("historyQuerySchema", () => {
  it("applies the paging defaults", () => {
    expect(historyQuerySchema.parse({})).toEqual({ limit: 20, offset: 0 });
  });

  it("coerces string values", () => {
    expect(historyQuerySchema.parse({ limit: "5", offset: "10" })).toEqual({ limit: 5, offset: 10 });
  });
});

describe("questionForClientSchema", () => {
  it("drops answer and explanation at runtime", () => {
    // Arrange: DB の行をそのまま渡してしまった場合を想定する
    const row = {
      id: "q-1",
      vocabularyId: "v-1",
      format: "fill-in-blank",
      prompt: "I ___ an old friend.",
      choices: ["ran into", "ran out", "ran over", "ran off"],
      answer: "ran into",
      explanation: "偶然出会う",
    };

    // Act
    const question = questionForClientSchema.parse(row);

    // Assert
    expect(question).toEqual({
      id: "q-1",
      format: "fill-in-blank",
      prompt: "I ___ an old friend.",
      choices: ["ran into", "ran out", "ran over", "ran off"],
    });
    expect(question).not.toHaveProperty("answer");
    expect(question).not.toHaveProperty("explanation");
  });

  it("does not have answer or explanation in its type", () => {
    expectTypeOf<QuestionForClient>().not.toHaveProperty("answer");
    expectTypeOf<QuestionForClient>().not.toHaveProperty("explanation");
  });
});
