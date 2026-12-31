import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "../../lib/db.js";
import type { GeneratedQuestion } from "../../lib/gemini/schema.js";
import {
  getGradableQuestion,
  listQuestionSummaries,
  listServableQuestions,
  saveGeneratedQuestions,
} from "../question.js";

const OWNER = "user-1";
const VOCABULARY_ID = "vocabulary-1";
const GENERATED_AT = new Date("2026-12-14T00:00:00.000Z");

const QUESTION: GeneratedQuestion = {
  format: "word-to-meaning",
  prompt: "I ran into him.",
  choices: ["偶然出会う", "走り去る", "追いかける", "立ち止まる"],
  answer: "偶然出会う",
  explanation: "解説",
};

function createDb({ owned = true, rows = [] as unknown[] } = {}) {
  const db = {
    question: {
      findMany: vi.fn(async () => rows),
      findFirst: vi.fn(async () => rows[0] ?? null),
      createMany: vi.fn(async ({ data }: { data: unknown[] }) => ({ count: data.length })),
    },
    vocabulary: {
      findFirst: vi.fn(async () => (owned ? { id: VOCABULARY_ID } : null)),
    },
  };
  return { db, client: db as unknown as PrismaClient };
}

describe("listQuestionSummaries", () => {
  it("scopes the query to the user's active vocabulary (Question has no userId)", async () => {
    // Arrange
    const { db, client } = createDb({ rows: [{ format: "word-to-meaning", prompt: "a" }] });

    // Act
    const result = await listQuestionSummaries(client, OWNER, VOCABULARY_ID);

    // Assert
    expect(result).toEqual([{ format: "word-to-meaning", prompt: "a" }]);
    expect(db.question.findMany).toHaveBeenCalledWith({
      where: { vocabularyId: VOCABULARY_ID, vocabulary: { userId: OWNER, deletedAt: null } },
      select: { format: true, prompt: true },
    });
  });
});

describe("saveGeneratedQuestions", () => {
  it("saves the questions for an owned vocabulary with the generation time", async () => {
    const { db, client } = createDb();

    const saved = await saveGeneratedQuestions(client, OWNER, VOCABULARY_ID, [QUESTION], GENERATED_AT);

    expect(saved).toBe(1);
    expect(db.vocabulary.findFirst).toHaveBeenCalledWith({
      where: { id: VOCABULARY_ID, userId: OWNER, deletedAt: null },
      select: { id: true },
    });
    expect(db.question.createMany).toHaveBeenCalledWith({
      data: [{ vocabularyId: VOCABULARY_ID, ...QUESTION, generatedAt: GENERATED_AT }],
    });
  });

  it("saves nothing when the vocabulary belongs to someone else or is deleted", async () => {
    const { db, client } = createDb({ owned: false });

    const saved = await saveGeneratedQuestions(client, OWNER, VOCABULARY_ID, [QUESTION], GENERATED_AT);

    expect(saved).toBe(0);
    expect(db.question.createMany).not.toHaveBeenCalled();
  });

  it("does not touch the database when there is nothing to save", async () => {
    const { db, client } = createDb();

    const saved = await saveGeneratedQuestions(client, OWNER, VOCABULARY_ID, [], GENERATED_AT);

    expect(saved).toBe(0);
    expect(db.vocabulary.findFirst).not.toHaveBeenCalled();
    expect(db.question.createMany).not.toHaveBeenCalled();
  });
});

describe("listServableQuestions", () => {
  it("returns the user's active questions without the answer or explanation", async () => {
    // Arrange
    const rows = [{ id: "q-1", vocabularyId: VOCABULARY_ID, format: "word-to-meaning", lastServedAt: null }];
    const { db, client } = createDb({ rows });

    // Act
    const result = await listServableQuestions(client, OWNER);

    // Assert
    expect(result).toEqual(rows);
    expect(db.question.findMany).toHaveBeenCalledWith({
      where: { vocabulary: { userId: OWNER, deletedAt: null } },
      select: { id: true, vocabularyId: true, format: true, lastServedAt: true },
    });
  });
});

describe("getGradableQuestion", () => {
  it("looks the question up through the user's vocabulary (Question has no userId)", async () => {
    // Arrange
    const row = { id: "q-1", answer: "偶然出会う", explanation: "解説" };
    const { db, client } = createDb({ rows: [row] });

    // Act
    const result = await getGradableQuestion(client, OWNER, "q-1");

    // Assert
    expect(result).toEqual(row);
    expect(db.question.findFirst).toHaveBeenCalledWith({
      where: { id: "q-1", vocabulary: { userId: OWNER } },
      select: { id: true, answer: true, explanation: true },
    });
  });

  it("returns null for another user's or a missing question", async () => {
    const { client } = createDb();

    expect(await getGradableQuestion(client, OWNER, "q-1")).toBeNull();
  });
});
