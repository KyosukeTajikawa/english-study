import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "../../db.js";
import type { GeneratedQuestion } from "../../gemini/schema.js";

const generateQuestionsForVocabulary = vi.fn();
const tryConsumeGeminiBudget = vi.fn();
const listQuestionSummaries = vi.fn();
const saveGeneratedQuestions = vi.fn();
const recordGenerationOutcome = vi.fn();

vi.mock("../../gemini/generate.js", () => ({ generateQuestionsForVocabulary }));
vi.mock("../../gemini/budget.js", () => ({ tryConsumeGeminiBudget }));
vi.mock("../../../repositories/question.js", () => ({ listQuestionSummaries, saveGeneratedQuestions }));
vi.mock("../../../repositories/vocabulary.js", () => ({ recordGenerationOutcome }));

const { generateAndSaveQuestions } = await import("../register.js");

const DB = {} as PrismaClient;
const USER = "user-1";
const NOW = Date.parse("2026-12-14T09:00:00.000Z");
const VOCABULARY = {
  id: "vocabulary-1",
  word: "run into",
  wordType: "idiom" as const,
  meaning: "偶然出会う",
  coreImage: null,
  examples: [],
};
const EXISTING = [{ format: "word-to-meaning", prompt: "I ran into him." }];
const QUESTION: GeneratedQuestion = {
  format: "fill-in-blank",
  prompt: "I ___ her.",
  choices: ["ran into", "ran out", "ran over", "ran after"],
  answer: "ran into",
  explanation: "解説",
};

const generateJson = vi.fn();
const deps = { generateJson, now: () => NOW };

beforeEach(() => {
  vi.clearAllMocks();
  listQuestionSummaries.mockResolvedValue(EXISTING);
  saveGeneratedQuestions.mockResolvedValue(1);
});

describe("generateAndSaveQuestions", () => {
  it("generates from the existing questions, saves the result and records the success", async () => {
    // Arrange
    generateQuestionsForVocabulary.mockResolvedValue({ status: "generated", questions: [QUESTION] });

    // Act
    const result = await generateAndSaveQuestions(DB, USER, VOCABULARY, 1, deps);

    // Assert
    expect(result).toEqual({ status: "saved", count: 1 });
    expect(listQuestionSummaries).toHaveBeenCalledWith(DB, USER, VOCABULARY.id);
    expect(generateQuestionsForVocabulary).toHaveBeenCalledWith(
      VOCABULARY,
      EXISTING,
      1,
      expect.objectContaining({ generateJson }),
    );
    expect(saveGeneratedQuestions).toHaveBeenCalledWith(DB, USER, VOCABULARY.id, [QUESTION], new Date(NOW));
    expect(recordGenerationOutcome).toHaveBeenCalledWith(DB, USER, VOCABULARY.id, "succeeded", new Date(NOW));
  });

  it("charges the Gemini budget to the user", async () => {
    generateQuestionsForVocabulary.mockImplementation(async (_v, _e, _c, generationDeps) => {
      await generationDeps.consumeBudget();
      return { status: "generated", questions: [QUESTION] };
    });

    await generateAndSaveQuestions(DB, USER, VOCABULARY, 1, deps);

    expect(tryConsumeGeminiBudget).toHaveBeenCalledWith(DB, USER, new Date(NOW));
  });

  it("records the failure and saves nothing when generation fails", async () => {
    generateQuestionsForVocabulary.mockResolvedValue({ status: "failed" });

    const result = await generateAndSaveQuestions(DB, USER, VOCABULARY, 1, deps);

    expect(result).toEqual({ status: "failed" });
    expect(saveGeneratedQuestions).not.toHaveBeenCalled();
    expect(recordGenerationOutcome).toHaveBeenCalledWith(DB, USER, VOCABULARY.id, "failed", new Date(NOW));
  });

  it("does not count an exhausted budget as a failure of the vocabulary", async () => {
    generateQuestionsForVocabulary.mockResolvedValue({ status: "budget-exceeded" });

    const result = await generateAndSaveQuestions(DB, USER, VOCABULARY, 1, deps);

    expect(result).toEqual({ status: "budget-exceeded" });
    expect(saveGeneratedQuestions).not.toHaveBeenCalled();
    expect(recordGenerationOutcome).not.toHaveBeenCalled();
  });

  it("does nothing when no questions are requested", async () => {
    const result = await generateAndSaveQuestions(DB, USER, VOCABULARY, 0, deps);

    expect(result).toEqual({ status: "saved", count: 0 });
    expect(listQuestionSummaries).not.toHaveBeenCalled();
    expect(generateQuestionsForVocabulary).not.toHaveBeenCalled();
    expect(recordGenerationOutcome).not.toHaveBeenCalled();
  });
});
