import { describe, expect, it } from "vitest";
import { gradeAnswer } from "../grading.js";

describe("gradeAnswer", () => {
  it("returns true for an exact match", () => {
    // Act
    const isCorrect = gradeAnswer("run into", "run into");

    // Assert
    expect(isCorrect).toBe(true);
  });

  it("returns false for a different choice", () => {
    expect(gradeAnswer("run out", "run into")).toBe(false);
  });

  it("ignores surrounding whitespace on both sides", () => {
    expect(gradeAnswer("  run into\n", "\trun into ")).toBe(true);
  });

  it("does not ignore whitespace inside the value", () => {
    expect(gradeAnswer("runinto", "run into")).toBe(false);
  });

  it("is case-insensitive", () => {
    expect(gradeAnswer("Run Into", "run INTO")).toBe(true);
  });

  it.each(["", "   "])("treats an empty answer (%j) as incorrect", (answer) => {
    expect(gradeAnswer(answer, "run into")).toBe(false);
  });

  it("does not treat an empty answer as correct even when the stored answer is empty", () => {
    expect(gradeAnswer("", "")).toBe(false);
  });
});
