import { describe, expect, it } from "vitest";
import { QUESTION_FORMATS, QUESTION_FORMAT_DESCRIPTIONS, planFormats, questionFormatSchema } from "../formats.js";

describe("QUESTION_FORMATS", () => {
  it("defines the three multiple-choice formats", () => {
    expect(QUESTION_FORMATS).toEqual(["meaning-to-word", "word-to-meaning", "fill-in-blank"]);
  });

  it("has a description for every format", () => {
    for (const format of QUESTION_FORMATS) {
      expect(QUESTION_FORMAT_DESCRIPTIONS[format]).toEqual(expect.any(String));
      expect(QUESTION_FORMAT_DESCRIPTIONS[format].length).toBeGreaterThan(0);
    }
  });
});

describe("questionFormatSchema", () => {
  it.each(QUESTION_FORMATS)("accepts %s", (format) => {
    expect(questionFormatSchema.safeParse(format).success).toBe(true);
  });

  it("rejects an unknown format", () => {
    expect(questionFormatSchema.safeParse("free-writing").success).toBe(false);
  });
});

describe("planFormats", () => {
  it("cycles through the formats in order when there are no existing questions", () => {
    expect(planFormats([], 4)).toEqual(["meaning-to-word", "word-to-meaning", "fill-in-blank", "meaning-to-word"]);
  });

  it("fills the least-used formats first", () => {
    // Arrange
    const existing = ["meaning-to-word", "meaning-to-word", "word-to-meaning"];

    // Act
    const planned = planFormats(existing, 3);

    // Assert
    expect(planned).toEqual(["fill-in-blank", "word-to-meaning", "fill-in-blank"]);
  });

  it("ignores unknown formats in the existing questions", () => {
    expect(planFormats(["legacy-format", "legacy-format"], 1)).toEqual(["meaning-to-word"]);
  });

  it("returns an empty list when the count is zero", () => {
    expect(planFormats([], 0)).toEqual([]);
  });
});
