import { beforeEach, describe, expect, it, vi } from "vitest";
import { GEMINI_MODEL } from "../../constants.js";
import { createGeminiGenerateJson } from "../client.js";
import { GENERATED_QUESTIONS_JSON_SCHEMA } from "../schema.js";

// ★ 実際の Gemini は呼ばない（doc/steps/06-question-engine.md「テスト」）。
const generateContent = vi.fn();
const constructorArgs: unknown[] = [];

vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = { generateContent };
    constructor(options: unknown) {
      constructorArgs.push(options);
    }
  },
}));

beforeEach(() => {
  generateContent.mockReset();
  constructorArgs.length = 0;
});

describe("createGeminiGenerateJson", () => {
  it("passes the API key to the SDK", () => {
    createGeminiGenerateJson("test-key");

    expect(constructorArgs).toEqual([{ apiKey: "test-key" }]);
  });

  it("requests structured JSON from the configured model and returns the text", async () => {
    // Arrange
    generateContent.mockResolvedValue({ text: '{"questions":[]}' });
    const signal = new AbortController().signal;

    // Act
    const text = await createGeminiGenerateJson("test-key")("プロンプト", signal);

    // Assert
    expect(text).toBe('{"questions":[]}');
    expect(generateContent).toHaveBeenCalledWith({
      model: GEMINI_MODEL,
      contents: "プロンプト",
      config: {
        responseMimeType: "application/json",
        responseJsonSchema: GENERATED_QUESTIONS_JSON_SCHEMA,
        abortSignal: signal,
      },
    });
  });

  it.each([undefined, ""])("throws when the response has no text (%j)", async (text) => {
    generateContent.mockResolvedValue({ text });

    await expect(createGeminiGenerateJson("test-key")("p", new AbortController().signal)).rejects.toThrow(
      "empty response",
    );
  });

  it("propagates SDK errors so the caller can retry", async () => {
    generateContent.mockRejectedValue(new Error("503 Service Unavailable"));

    await expect(createGeminiGenerateJson("test-key")("p", new AbortController().signal)).rejects.toThrow("503");
  });
});
