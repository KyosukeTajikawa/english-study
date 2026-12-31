import { describe, expect, it } from "vitest";
import type { VocabularyInput } from "@shared/schemas/vocabulary";
import {
  createVocabulary,
  deleteVocabulary,
  getVocabulary,
  listVocabularies,
  recordGenerationOutcome,
  updateVocabulary,
} from "../vocabulary.js";
import { createFakeVocabularyDb, createRow } from "./fake-vocabulary-db.js";

const OWNER = "user-1";
const OTHER = "user-2";

const INPUT: VocabularyInput = {
  word: "meticulous",
  wordType: "word",
  meaning: "きわめて慎重な",
  coreImage: null,
  examples: ["She is meticulous."],
  source: null,
};

function day(date: number): Date {
  return new Date(`2026-11-${String(date).padStart(2, "0")}T00:00:00.000Z`);
}

describe("listVocabularies", () => {
  it("returns only the user's own rows, newest first", async () => {
    // Arrange
    const { db } = createFakeVocabularyDb([
      createRow({ id: "old", userId: OWNER, createdAt: day(1) }),
      createRow({ id: "new", userId: OWNER, createdAt: day(3) }),
      createRow({ id: "others", userId: OTHER, createdAt: day(2) }),
    ]);

    // Act
    const result = await listVocabularies(db, OWNER, { limit: 20, offset: 0 });

    // Assert
    expect(result.items.map((item) => item.id)).toEqual(["new", "old"]);
    expect(result.total).toBe(2);
  });

  it("excludes logically deleted rows from both the items and the total", async () => {
    const { db } = createFakeVocabularyDb([
      createRow({ id: "alive", userId: OWNER }),
      createRow({ id: "deleted", userId: OWNER, deletedAt: day(5) }),
    ]);

    const result = await listVocabularies(db, OWNER, { limit: 20, offset: 0 });

    expect(result.items.map((item) => item.id)).toEqual(["alive"]);
    expect(result.total).toBe(1);
  });

  it("applies limit and offset", async () => {
    const { db } = createFakeVocabularyDb(
      [1, 2, 3, 4].map((date) => createRow({ id: `v${date}`, userId: OWNER, createdAt: day(date) })),
    );

    const result = await listVocabularies(db, OWNER, { limit: 2, offset: 1 });

    expect(result.items.map((item) => item.id)).toEqual(["v3", "v2"]);
    expect(result).toMatchObject({ total: 4, limit: 2, offset: 1 });
  });

  it("does not expose internal columns", async () => {
    const { db } = createFakeVocabularyDb([createRow({ userId: OWNER })]);

    const [item] = (await listVocabularies(db, OWNER, { limit: 20, offset: 0 })).items;

    expect(item).not.toHaveProperty("userId");
    expect(item).not.toHaveProperty("deletedAt");
    expect(item).not.toHaveProperty("generationFailCount");
  });
});

describe("getVocabulary", () => {
  it("returns the user's row", async () => {
    const { db } = createFakeVocabularyDb([createRow({ id: "v1", userId: OWNER })]);

    expect(await getVocabulary(db, OWNER, "v1")).toMatchObject({ id: "v1" });
  });

  it("cannot read another user's row", async () => {
    const { db } = createFakeVocabularyDb([createRow({ id: "v1", userId: OTHER })]);

    expect(await getVocabulary(db, OWNER, "v1")).toBeNull();
  });

  it("does not return a deleted row", async () => {
    const { db } = createFakeVocabularyDb([createRow({ id: "v1", userId: OWNER, deletedAt: day(5) })]);

    expect(await getVocabulary(db, OWNER, "v1")).toBeNull();
  });
});

describe("createVocabulary", () => {
  it("creates the row for the given user", async () => {
    const { db, rows } = createFakeVocabularyDb();

    const created = await createVocabulary(db, OWNER, INPUT);

    expect(created).toMatchObject({ word: "meticulous", examples: ["She is meticulous."] });
    expect(rows()).toHaveLength(1);
    expect(rows()[0]?.userId).toBe(OWNER);
  });
});

describe("updateVocabulary", () => {
  it("updates the user's row and returns it", async () => {
    const { db } = createFakeVocabularyDb([createRow({ id: "v1", userId: OWNER })]);

    const updated = await updateVocabulary(db, OWNER, "v1", INPUT);

    expect(updated).toMatchObject({ id: "v1", word: "meticulous" });
  });

  it("resets the generation failure state so generation is retried", async () => {
    const { db, rows } = createFakeVocabularyDb([
      createRow({ id: "v1", userId: OWNER, generationFailCount: 3, lastGenerationAttemptAt: day(4) }),
    ]);

    await updateVocabulary(db, OWNER, "v1", INPUT);

    expect(rows()[0]).toMatchObject({ generationFailCount: 0, lastGenerationAttemptAt: null });
  });

  it("cannot update another user's row", async () => {
    const { db, rows } = createFakeVocabularyDb([createRow({ id: "v1", userId: OTHER, word: "original" })]);

    const updated = await updateVocabulary(db, OWNER, "v1", INPUT);

    expect(updated).toBeNull();
    expect(rows()[0]?.word).toBe("original");
  });

  it("returns null when the row is deleted", async () => {
    const { db } = createFakeVocabularyDb([createRow({ id: "v1", userId: OWNER, deletedAt: day(5) })]);

    expect(await updateVocabulary(db, OWNER, "v1", INPUT)).toBeNull();
  });

  it("returns null when the row does not exist", async () => {
    const { db } = createFakeVocabularyDb();

    expect(await updateVocabulary(db, OWNER, "missing", INPUT)).toBeNull();
  });
});

describe("deleteVocabulary", () => {
  it("logically deletes the user's row without removing it", async () => {
    const { db, rows } = createFakeVocabularyDb([createRow({ id: "v1", userId: OWNER })]);

    const deleted = await deleteVocabulary(db, OWNER, "v1");

    expect(deleted).toBe(true);
    expect(rows()).toHaveLength(1);
    expect(rows()[0]?.deletedAt).toBeInstanceOf(Date);
  });

  it("cannot delete another user's row", async () => {
    const { db, rows } = createFakeVocabularyDb([createRow({ id: "v1", userId: OTHER })]);

    expect(await deleteVocabulary(db, OWNER, "v1")).toBe(false);
    expect(rows()[0]?.deletedAt).toBeNull();
  });

  it("returns false for a row that is already deleted", async () => {
    const deletedAt = day(5);
    const { db, rows } = createFakeVocabularyDb([createRow({ id: "v1", userId: OWNER, deletedAt })]);

    expect(await deleteVocabulary(db, OWNER, "v1")).toBe(false);
    expect(rows()[0]?.deletedAt).toEqual(deletedAt);
  });
});

describe("recordGenerationOutcome", () => {
  const attemptedAt = day(10);

  it("resets the failure count after a successful generation", async () => {
    // Arrange
    const { db, rows } = createFakeVocabularyDb([createRow({ id: "v1", userId: OWNER, generationFailCount: 2 })]);

    // Act
    await recordGenerationOutcome(db, OWNER, "v1", "succeeded", attemptedAt);

    // Assert
    expect(rows()[0]).toMatchObject({ generationFailCount: 0, lastGenerationAttemptAt: attemptedAt });
  });

  it("increments the failure count after a failed generation", async () => {
    const { db, rows } = createFakeVocabularyDb([createRow({ id: "v1", userId: OWNER, generationFailCount: 1 })]);

    await recordGenerationOutcome(db, OWNER, "v1", "failed", attemptedAt);

    expect(rows()[0]).toMatchObject({ generationFailCount: 2, lastGenerationAttemptAt: attemptedAt });
  });

  it("does not touch another user's vocabulary", async () => {
    const { db, rows } = createFakeVocabularyDb([createRow({ id: "v1", userId: OTHER, generationFailCount: 1 })]);

    await recordGenerationOutcome(db, OWNER, "v1", "failed", attemptedAt);

    expect(rows()[0]).toMatchObject({ generationFailCount: 1, lastGenerationAttemptAt: null });
  });
});
