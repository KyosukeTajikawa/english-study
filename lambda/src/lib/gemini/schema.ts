import { z } from "zod";
import { CHOICES_PER_QUESTION, FILL_IN_BLANK_MARKER, questionFormatSchema } from "../questions/formats.js";

/**
 * Gemini が生成した問題の Zod スキーマ（doc/steps/06-question-engine.md の 5）。
 *
 * ★ 構造化出力を指定しても、モデルは指示に反した出力を返しうる。
 *   JSON.parse の直後に必ずこのスキーマを通し、通らなければ再試行する。
 *   既存問題との重複は DB の状態に依存するため、ここではなく生成処理側で見る。
 */

export const PROMPT_MAX_LENGTH = 500;
export const CHOICE_MAX_LENGTH = 200;
export const EXPLANATION_MAX_LENGTH = 1000;

function requiredText(maxLength: number) {
  return z.string().trim().min(1).max(maxLength);
}

/** 選択肢の重複判定用。大文字小文字と前後の空白の違いは同じ選択肢とみなす。 */
function normalizeChoice(choice: string): string {
  return choice.trim().toLowerCase();
}

function hasDuplicates(values: readonly string[]): boolean {
  return new Set(values.map(normalizeChoice)).size !== values.length;
}

export const generatedQuestionSchema = z
  .object({
    format: questionFormatSchema,
    prompt: requiredText(PROMPT_MAX_LENGTH),
    choices: z.array(requiredText(CHOICE_MAX_LENGTH)).length(CHOICES_PER_QUESTION),
    answer: requiredText(CHOICE_MAX_LENGTH),
    explanation: requiredText(EXPLANATION_MAX_LENGTH),
  })
  // ★ モデルはここを最も間違える。正解が選択肢に無い問題は解けない。
  .refine((question) => question.choices.includes(question.answer), {
    error: "answer が choices に含まれていない",
    path: ["answer"],
  })
  .refine((question) => !hasDuplicates(question.choices), {
    error: "choices が重複している",
    path: ["choices"],
  })
  .refine((question) => question.format !== "fill-in-blank" || question.prompt.includes(FILL_IN_BLANK_MARKER), {
    error: `fill-in-blank の prompt に ${FILL_IN_BLANK_MARKER} が含まれていない`,
    path: ["prompt"],
  });

export type GeneratedQuestion = z.infer<typeof generatedQuestionSchema>;

/**
 * Gemini の応答全体。1回の呼び出しで複数問を受け取る。
 * 1問でも不正なら応答全体を不正とみなす（部分的に壊れた応答は他の問題も信用しない）。
 */
export const generatedQuestionsResponseSchema = z.object({
  questions: z.array(generatedQuestionSchema).min(1),
});

export type GeneratedQuestionsResponse = z.infer<typeof generatedQuestionsResponseSchema>;
