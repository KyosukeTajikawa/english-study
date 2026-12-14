import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  GEMINI_MAX_RETRIES,
  GEMINI_RETRY_BASE_DELAY_MS,
  GEMINI_TIMEOUT_MS,
  GEMINI_TOTAL_BUDGET_MS,
} from "../../constants.js";
import type { GenerateJson } from "../client.js";
import { generateQuestionsForVocabulary, type GenerationDeps } from "../generate.js";
import type { GeneratedQuestion } from "../schema.js";

const VOCABULARY = {
  id: "vocabulary-1",
  word: "run into",
  wordType: "idiom" as const,
  meaning: "偶然出会う",
  coreImage: null,
  examples: ["I ran into an old friend."],
};

const MAX_ATTEMPTS = GEMINI_MAX_RETRIES + 1;

function question(prompt: string, overrides: Partial<GeneratedQuestion> = {}): GeneratedQuestion {
  return {
    format: "word-to-meaning",
    prompt,
    choices: ["偶然出会う", "走り去る", "追いかける", "立ち止まる"],
    answer: "偶然出会う",
    explanation: "解説",
    ...overrides,
  };
}

function responseOf(...questions: GeneratedQuestion[]): string {
  return JSON.stringify({ questions });
}

function createDeps(responses: ReadonlyArray<string | Error>, overrides: Partial<GenerationDeps> = {}) {
  let call = 0;
  const generateJson = vi.fn<GenerateJson>(async () => {
    const response = responses[Math.min(call, responses.length - 1)];
    call += 1;
    if (response === undefined || response instanceof Error) throw response;
    return response;
  });
  const deps: GenerationDeps = {
    generateJson,
    consumeBudget: vi.fn(async () => true),
    now: () => 0,
    sleep: vi.fn(async () => undefined),
    ...overrides,
  };
  return { deps, generateJson };
}

beforeEach(() => {
  // 失敗時の警告ログでテスト出力を汚さない。
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("generateQuestionsForVocabulary", () => {
  it("returns the generated questions from a valid response", async () => {
    // Arrange
    const { deps, generateJson } = createDeps([responseOf(question("I ran into him."))]);

    // Act
    const result = await generateQuestionsForVocabulary(VOCABULARY, [], 1, deps);

    // Assert
    expect(result).toEqual({ status: "generated", questions: [question("I ran into him.")] });
    expect(generateJson).toHaveBeenCalledTimes(1);
    expect(deps.consumeBudget).toHaveBeenCalledTimes(1);
  });

  it("asks for the least-used formats in the prompt", async () => {
    const { deps, generateJson } = createDeps([responseOf(question("I ran into him."))]);
    const existing = [
      { format: "meaning-to-word", prompt: "a" },
      { format: "word-to-meaning", prompt: "b" },
    ];

    await generateQuestionsForVocabulary(VOCABULARY, existing, 1, deps);

    expect(generateJson.mock.calls[0]?.[0]).toContain("1. fill-in-blank");
  });

  it("does not call Gemini or consume the budget when nothing needs generating", async () => {
    const { deps, generateJson } = createDeps([responseOf(question("x"))]);

    const result = await generateQuestionsForVocabulary(VOCABULARY, [], 0, deps);

    expect(result).toEqual({ status: "generated", questions: [] });
    expect(generateJson).not.toHaveBeenCalled();
    expect(deps.consumeBudget).not.toHaveBeenCalled();
  });

  it("retries after a response that is not JSON", async () => {
    const { deps, generateJson } = createDeps(["not json", responseOf(question("I ran into him."))]);

    const result = await generateQuestionsForVocabulary(VOCABULARY, [], 1, deps);

    expect(result.status).toBe("generated");
    expect(generateJson).toHaveBeenCalledTimes(2);
  });

  it("retries when the answer is not one of the choices", async () => {
    const invalid = question("I ran into him.", { answer: "出会わない" });
    const { deps, generateJson } = createDeps([responseOf(invalid), responseOf(question("I ran into him."))]);

    const result = await generateQuestionsForVocabulary(VOCABULARY, [], 1, deps);

    expect(result.status).toBe("generated");
    expect(generateJson).toHaveBeenCalledTimes(2);
  });

  it("retries when the choices are duplicated", async () => {
    const invalid = question("I ran into him.", { choices: ["偶然出会う", "偶然出会う", "走る", "歩く"] });
    const { deps, generateJson } = createDeps([responseOf(invalid), responseOf(question("I ran into him."))]);

    const result = await generateQuestionsForVocabulary(VOCABULARY, [], 1, deps);

    expect(result.status).toBe("generated");
    expect(generateJson).toHaveBeenCalledTimes(2);
  });

  it("retries after an API error", async () => {
    const { deps, generateJson } = createDeps([new Error("503"), responseOf(question("I ran into him."))]);

    const result = await generateQuestionsForVocabulary(VOCABULARY, [], 1, deps);

    expect(result.status).toBe("generated");
    expect(generateJson).toHaveBeenCalledTimes(2);
  });

  it("returns failed without throwing when every attempt fails", async () => {
    const { deps, generateJson } = createDeps([new Error("503")]);

    const result = await generateQuestionsForVocabulary(VOCABULARY, [], 1, deps);

    expect(result).toEqual({ status: "failed" });
    expect(generateJson).toHaveBeenCalledTimes(MAX_ATTEMPTS);
  });

  it("backs off exponentially between attempts", async () => {
    const { deps } = createDeps([new Error("503")]);

    await generateQuestionsForVocabulary(VOCABULARY, [], 1, deps);

    expect(vi.mocked(deps.sleep!).mock.calls.map(([ms]) => ms)).toEqual(
      Array.from({ length: GEMINI_MAX_RETRIES }, (_, retry) => GEMINI_RETRY_BASE_DELAY_MS * 2 ** retry),
    );
  });

  it("drops questions that duplicate existing ones, ignoring case and spacing", async () => {
    const existing = [{ format: "word-to-meaning", prompt: "I ran into  him." }];
    const { deps } = createDeps([responseOf(question("i ran into him."), question("I ran into her."))]);

    const result = await generateQuestionsForVocabulary(VOCABULARY, existing, 2, deps);

    expect(result).toEqual({ status: "generated", questions: [question("I ran into her.")] });
  });

  it("regenerates when every question duplicates an existing one", async () => {
    const existing = [{ format: "word-to-meaning", prompt: "I ran into him." }];
    const { deps, generateJson } = createDeps([
      responseOf(question("I ran into him.")),
      responseOf(question("I ran into her.")),
    ]);

    const result = await generateQuestionsForVocabulary(VOCABULARY, existing, 1, deps);

    expect(result).toEqual({ status: "generated", questions: [question("I ran into her.")] });
    expect(generateJson).toHaveBeenCalledTimes(2);
  });

  it("drops duplicates within the same response", async () => {
    const { deps } = createDeps([responseOf(question("I ran into him."), question("I ran into him."))]);

    const result = await generateQuestionsForVocabulary(VOCABULARY, [], 2, deps);

    expect(result).toEqual({ status: "generated", questions: [question("I ran into him.")] });
  });

  it("keeps at most the requested number of questions", async () => {
    const { deps } = createDeps([responseOf(question("a"), question("b"), question("c"))]);

    const result = await generateQuestionsForVocabulary(VOCABULARY, [], 2, deps);

    expect(result).toEqual({ status: "generated", questions: [question("a"), question("b")] });
  });

  it("stops without calling Gemini when the daily budget is exhausted", async () => {
    const { deps, generateJson } = createDeps([responseOf(question("a"))], {
      consumeBudget: vi.fn(async () => false),
    });

    const result = await generateQuestionsForVocabulary(VOCABULARY, [], 1, deps);

    expect(result).toEqual({ status: "budget-exceeded" });
    expect(generateJson).not.toHaveBeenCalled();
  });

  it("stops retrying once the total time budget is used up", async () => {
    // Arrange: 1回目の呼び出しで合計予算を使い切ったことにする。
    let elapsed = 0;
    const { deps, generateJson } = createDeps([new Error("503")], { now: () => elapsed });
    generateJson.mockImplementationOnce(async () => {
      elapsed = GEMINI_TOTAL_BUDGET_MS;
      throw new Error("503");
    });

    // Act
    const result = await generateQuestionsForVocabulary(VOCABULARY, [], 1, deps);

    // Assert
    expect(result).toEqual({ status: "failed" });
    expect(generateJson).toHaveBeenCalledTimes(1);
  });

  it("aborts an attempt that exceeds the per-call timeout and retries", async () => {
    // Arrange
    vi.useFakeTimers();
    const signals: AbortSignal[] = [];
    const { deps, generateJson } = createDeps([responseOf(question("I ran into him."))]);
    generateJson.mockImplementationOnce((_prompt: string, signal: AbortSignal) => {
      signals.push(signal);
      return new Promise<string>(() => undefined);
    });

    // Act
    const pending = generateQuestionsForVocabulary(VOCABULARY, [], 1, deps);
    await vi.advanceTimersByTimeAsync(GEMINI_TIMEOUT_MS);
    const result = await pending;

    // Assert
    expect(signals[0]?.aborted).toBe(true);
    expect(result.status).toBe("generated");
    expect(generateJson).toHaveBeenCalledTimes(2);
  });

  it("shortens the per-call timeout to what is left of the total budget", async () => {
    vi.useFakeTimers();
    const remaining = 1_000;
    // 開始時刻は 0、1回目の呼び出し直前には残り remaining ミリ秒まで経過していることにする。
    const clock = [0, GEMINI_TOTAL_BUDGET_MS - remaining];
    const { deps, generateJson } = createDeps([responseOf(question("a"))], {
      now: () => clock.shift() ?? GEMINI_TOTAL_BUDGET_MS,
    });
    let signal: AbortSignal | undefined;
    generateJson.mockImplementationOnce((_prompt: string, received: AbortSignal) => {
      signal = received;
      return new Promise<string>(() => undefined);
    });

    const pending = generateQuestionsForVocabulary(VOCABULARY, [], 1, deps);
    await vi.advanceTimersByTimeAsync(remaining);
    await pending;

    expect(signal?.aborted).toBe(true);
  });
});
