import type { Vocabulary } from "@shared/schemas/vocabulary";
import { EXISTING_PROMPT_SUMMARY_LENGTH } from "../constants.js";
import {
  CHOICES_PER_QUESTION,
  FILL_IN_BLANK_MARKER,
  QUESTION_FORMAT_DESCRIPTIONS,
  type QuestionFormat,
} from "../questions/formats.js";

/**
 * Gemini へのプロンプトを組み立てる（純粋関数。doc/steps/06-question-engine.md の 5）。
 *
 * ★ Vocabulary.source（出典）は渡さない。表記が揺れる自由記述で、
 *   生成品質への寄与が未検証のため。型で受け取れないようにしてある。
 */

export type PromptVocabulary = Pick<Vocabulary, "word" | "wordType" | "meaning" | "coreImage" | "examples">;

export interface QuestionPromptInput {
  vocabulary: PromptVocabulary;
  /** 生成してほしい問題の形式。1要素が1問。 */
  formats: readonly QuestionFormat[];
  /** 既存問題の prompt。重複回避のため先頭だけを載せる。 */
  existingPrompts: readonly string[];
}

const WORD_TYPE_LABELS: Readonly<Record<PromptVocabulary["wordType"], string>> = {
  word: "単語",
  idiom: "イディオム",
};

export function buildQuestionPrompt({ vocabulary, formats, existingPrompts }: QuestionPromptInput): string {
  return [
    `あなたは日本人の英語学習者向けに${CHOICES_PER_QUESTION}択問題を作る講師です。`,
    "",
    "## 対象",
    ...describeVocabulary(vocabulary),
    "",
    "## 作る問題",
    `次の順に${formats.length}問作ってください。`,
    ...formats.map((format, index) => `${index + 1}. ${format}`),
    "",
    "## 形式の説明",
    ...describeFormats(formats),
    "",
    "## ルール",
    `- choices はちょうど${CHOICES_PER_QUESTION}つ。互いに重複させない`,
    "- answer は choices のいずれかと完全に一致させる。正解は1つだけにする",
    "- 不正解の選択肢は、紛らわしいが明確に誤りであるものにする",
    "- explanation は日本語で、なぜその答えになるかを簡潔に説明する",
    `- fill-in-blank の prompt には空欄として ${FILL_IN_BLANK_MARKER} をちょうど1つ含める`,
    "- 既存の問題と同じ prompt にしない",
    "",
    describeExistingPrompts(existingPrompts),
  ].join("\n");
}

function describeVocabulary({ word, wordType, meaning, coreImage, examples }: PromptVocabulary): string[] {
  return [
    `${WORD_TYPE_LABELS[wordType]}: ${word}`,
    `意味: ${meaning}`,
    ...(coreImage ? [`コアイメージ: ${coreImage}`] : []),
    ...(examples.length > 0 ? ["例文:", ...examples.map((example) => `- ${example}`)] : []),
  ];
}

function describeFormats(formats: readonly QuestionFormat[]): string[] {
  const unique = [...new Set(formats)];
  return unique.map((format) => `- ${format}: ${QUESTION_FORMAT_DESCRIPTIONS[format]}`);
}

function describeExistingPrompts(existingPrompts: readonly string[]): string {
  if (existingPrompts.length === 0) return "既存の問題: なし";
  return ["既存の問題（先頭のみ）:", ...existingPrompts.map((prompt) => `- ${summarize(prompt)}`)].join("\n");
}

function summarize(prompt: string): string {
  if (prompt.length <= EXISTING_PROMPT_SUMMARY_LENGTH) return prompt;
  return `${prompt.slice(0, EXISTING_PROMPT_SUMMARY_LENGTH)}…`;
}
