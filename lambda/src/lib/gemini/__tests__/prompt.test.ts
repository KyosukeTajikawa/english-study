import { describe, expect, it } from "vitest";
import { EXISTING_PROMPT_SUMMARY_LENGTH } from "../../constants.js";
import { QUESTION_FORMAT_DESCRIPTIONS } from "../../questions/formats.js";
import { buildQuestionPrompt, type PromptVocabulary } from "../prompt.js";

const VOCABULARY: PromptVocabulary = {
  word: "run into",
  wordType: "idiom",
  meaning: "偶然出会う",
  coreImage: "進む途中で突き当たる",
  examples: ["I ran into an old friend.", "We ran into a problem."],
};

describe("buildQuestionPrompt", () => {
  it("includes the word, its type, meaning, core image and examples", () => {
    // Act
    const prompt = buildQuestionPrompt({ vocabulary: VOCABULARY, formats: ["word-to-meaning"], existingPrompts: [] });

    // Assert
    expect(prompt).toContain("run into");
    expect(prompt).toContain("イディオム");
    expect(prompt).toContain("偶然出会う");
    expect(prompt).toContain("進む途中で突き当たる");
    expect(prompt).toContain("I ran into an old friend.");
    expect(prompt).toContain("We ran into a problem.");
  });

  it("still builds a prompt when the core image and examples are empty", () => {
    const vocabulary = { ...VOCABULARY, wordType: "word" as const, coreImage: null, examples: [] };

    const prompt = buildQuestionPrompt({ vocabulary, formats: ["meaning-to-word"], existingPrompts: [] });

    expect(prompt).toContain("run into");
    expect(prompt).toContain("単語");
    expect(prompt).not.toContain("コアイメージ:");
    expect(prompt).not.toContain("null");
  });

  it("lists the requested formats in order with their descriptions and the total count", () => {
    const prompt = buildQuestionPrompt({
      vocabulary: VOCABULARY,
      formats: ["fill-in-blank", "word-to-meaning"],
      existingPrompts: [],
    });

    expect(prompt).toContain("2問");
    expect(prompt.indexOf("1. fill-in-blank")).toBeGreaterThan(-1);
    expect(prompt.indexOf("1. fill-in-blank")).toBeLessThan(prompt.indexOf("2. word-to-meaning"));
    expect(prompt).toContain(QUESTION_FORMAT_DESCRIPTIONS["fill-in-blank"]);
    expect(prompt).toContain(QUESTION_FORMAT_DESCRIPTIONS["word-to-meaning"]);
  });

  it("describes each format only once even when it is requested several times", () => {
    const prompt = buildQuestionPrompt({
      vocabulary: VOCABULARY,
      formats: ["word-to-meaning", "word-to-meaning"],
      existingPrompts: [],
    });

    expect(prompt.split(QUESTION_FORMAT_DESCRIPTIONS["word-to-meaning"])).toHaveLength(2);
  });

  it("lists existing prompts truncated to the summary length so they are avoided", () => {
    const longPrompt = "x".repeat(EXISTING_PROMPT_SUMMARY_LENGTH + 20);

    const prompt = buildQuestionPrompt({
      vocabulary: VOCABULARY,
      formats: ["word-to-meaning"],
      existingPrompts: ["I ran into my teacher.", longPrompt],
    });

    expect(prompt).toContain("I ran into my teacher.");
    expect(prompt).toContain(`${"x".repeat(EXISTING_PROMPT_SUMMARY_LENGTH)}…`);
    expect(prompt).not.toContain("x".repeat(EXISTING_PROMPT_SUMMARY_LENGTH + 1));
  });

  it("says there are no existing questions when the list is empty", () => {
    const prompt = buildQuestionPrompt({ vocabulary: VOCABULARY, formats: ["word-to-meaning"], existingPrompts: [] });

    expect(prompt).toContain("既存の問題: なし");
  });

  it("states the rules the schema validation relies on", () => {
    const prompt = buildQuestionPrompt({ vocabulary: VOCABULARY, formats: ["fill-in-blank"], existingPrompts: [] });

    expect(prompt).toContain("answer は choices のいずれかと完全に一致");
    expect(prompt).toContain("___");
  });
});
