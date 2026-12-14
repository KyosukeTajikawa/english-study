import { describe, expect, it } from "vitest";
import { QUESTION_FORMATS, QUESTION_FORMAT_DESCRIPTIONS, questionFormatSchema } from "../formats.js";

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
