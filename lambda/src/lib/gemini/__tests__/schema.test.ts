import { describe, expect, it } from "vitest";
import { CHOICES_PER_QUESTION, FILL_IN_BLANK_MARKER, QUESTION_FORMATS } from "../../questions/formats.js";
import {
  EXPLANATION_MAX_LENGTH,
  GENERATED_QUESTIONS_JSON_SCHEMA,
  PROMPT_MAX_LENGTH,
  generatedQuestionSchema,
  generatedQuestionsResponseSchema,
} from "../schema.js";

const VALID_QUESTION = {
  format: "word-to-meaning",
  prompt: "run into",
  choices: ["偶然出会う", "走り去る", "追いかける", "立ち止まる"],
  answer: "偶然出会う",
  explanation: "「進む途中で突き当たる」イメージから「偶然出会う」。",
} as const;

function issueMessages(input: unknown): string[] {
  const result = generatedQuestionSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
}

describe("generatedQuestionSchema", () => {
  it("accepts a valid question", () => {
    // Act
    const result = generatedQuestionSchema.safeParse(VALID_QUESTION);

    // Assert
    expect(result.success).toBe(true);
  });

  it("trims surrounding whitespace from every text field", () => {
    const result = generatedQuestionSchema.parse({
      ...VALID_QUESTION,
      prompt: "  run into ",
      choices: [" 偶然出会う", "走り去る ", "追いかける", "立ち止まる"],
      answer: " 偶然出会う ",
      explanation: " 解説 ",
    });

    expect(result).toEqual({
      ...VALID_QUESTION,
      choices: ["偶然出会う", "走り去る", "追いかける", "立ち止まる"],
      explanation: "解説",
    });
  });

  it("rejects an unknown format", () => {
    expect(generatedQuestionSchema.safeParse({ ...VALID_QUESTION, format: "free-writing" }).success).toBe(false);
  });

  it("rejects an answer that is not one of the choices", () => {
    expect(issueMessages({ ...VALID_QUESTION, answer: "出会わない" })).toContain("answer が choices に含まれていない");
  });

  it("rejects duplicate choices, ignoring case and surrounding whitespace", () => {
    const choices = ["Run into", "run into ", "run out", "run over"];

    expect(issueMessages({ ...VALID_QUESTION, format: "meaning-to-word", choices, answer: "run out" })).toContain(
      "choices が重複している",
    );
  });

  it(`rejects fewer than ${CHOICES_PER_QUESTION} choices`, () => {
    expect(generatedQuestionSchema.safeParse({ ...VALID_QUESTION, choices: VALID_QUESTION.choices.slice(0, 3) }).success).toBe(
      false,
    );
  });

  it(`rejects more than ${CHOICES_PER_QUESTION} choices`, () => {
    const choices = [...VALID_QUESTION.choices, "踏みとどまる"];

    expect(generatedQuestionSchema.safeParse({ ...VALID_QUESTION, choices }).success).toBe(false);
  });

  it("rejects an empty choice", () => {
    const choices = ["偶然出会う", "走り去る", "追いかける", "  "];

    expect(generatedQuestionSchema.safeParse({ ...VALID_QUESTION, choices }).success).toBe(false);
  });

  it.each(["prompt", "answer", "explanation"] as const)("rejects a blank %s", (field) => {
    expect(generatedQuestionSchema.safeParse({ ...VALID_QUESTION, [field]: "   " }).success).toBe(false);
  });

  it("rejects a prompt that is too long", () => {
    const prompt = "a".repeat(PROMPT_MAX_LENGTH + 1);

    expect(generatedQuestionSchema.safeParse({ ...VALID_QUESTION, prompt }).success).toBe(false);
  });

  it("rejects an explanation that is too long", () => {
    const explanation = "a".repeat(EXPLANATION_MAX_LENGTH + 1);

    expect(generatedQuestionSchema.safeParse({ ...VALID_QUESTION, explanation }).success).toBe(false);
  });

  describe("fill-in-blank", () => {
    const FILL_IN_BLANK = {
      format: "fill-in-blank",
      prompt: `I ${FILL_IN_BLANK_MARKER} an old friend at the station.`,
      choices: ["ran into", "ran out", "ran over", "ran after"],
      answer: "ran into",
      explanation: "「偶然出会う」は run into。",
    } as const;

    it("accepts a prompt that contains the blank marker", () => {
      expect(generatedQuestionSchema.safeParse(FILL_IN_BLANK).success).toBe(true);
    });

    it("rejects a prompt without the blank marker", () => {
      const prompt = "I ran into an old friend at the station.";

      expect(issueMessages({ ...FILL_IN_BLANK, prompt })).toContain(
        `fill-in-blank の prompt に ${FILL_IN_BLANK_MARKER} が含まれていない`,
      );
    });
  });

  it("does not require the blank marker for other formats", () => {
    expect(VALID_QUESTION.prompt).not.toContain(FILL_IN_BLANK_MARKER);
    expect(generatedQuestionSchema.safeParse(VALID_QUESTION).success).toBe(true);
  });

  it("drops keys that are not part of the schema", () => {
    const result = generatedQuestionSchema.parse({ ...VALID_QUESTION, id: "injected", lastServedAt: "2026-01-01" });

    expect(result).not.toHaveProperty("id");
    expect(result).not.toHaveProperty("lastServedAt");
  });
});

describe("generatedQuestionsResponseSchema", () => {
  it("accepts a list of valid questions", () => {
    const result = generatedQuestionsResponseSchema.safeParse({ questions: [VALID_QUESTION] });

    expect(result.success).toBe(true);
  });

  it("rejects an empty list", () => {
    expect(generatedQuestionsResponseSchema.safeParse({ questions: [] }).success).toBe(false);
  });

  it("rejects the whole response when any question is invalid", () => {
    const invalid = { ...VALID_QUESTION, answer: "出会わない" };

    expect(generatedQuestionsResponseSchema.safeParse({ questions: [VALID_QUESTION, invalid] }).success).toBe(false);
  });

  it.each([null, "not json object", { items: [VALID_QUESTION] }])("rejects a malformed response: %j", (input) => {
    expect(generatedQuestionsResponseSchema.safeParse(input).success).toBe(false);
  });
});

describe("GENERATED_QUESTIONS_JSON_SCHEMA", () => {
  const item = GENERATED_QUESTIONS_JSON_SCHEMA.properties.questions.items;

  it("lists the same formats as the Zod schema", () => {
    expect(item.properties.format.enum).toEqual([...QUESTION_FORMATS]);
  });

  it("requires exactly the number of choices the Zod schema expects", () => {
    expect(item.properties.choices.minItems).toBe(CHOICES_PER_QUESTION);
    expect(item.properties.choices.maxItems).toBe(CHOICES_PER_QUESTION);
  });

  it("requires every field the Zod schema requires", () => {
    expect([...item.required].sort()).toEqual(Object.keys(generatedQuestionSchema.shape).sort());
  });
});
