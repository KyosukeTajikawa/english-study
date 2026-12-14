import { z } from "zod";

/**
 * 出題形式の定義（doc/steps/06-question-engine.md「着手前に確定すること」）。
 *
 * ★ 初期は選択式のみ。全形式が選択式なので、
 *   「answer が choices に含まれているか」を形式によらず一律に検証できる。
 *   記述式を足すときは choices を nullable にし、検証を形式ごとに分岐させること。
 */

export const QUESTION_FORMATS = ["meaning-to-word", "word-to-meaning", "fill-in-blank"] as const;

export const questionFormatSchema = z.enum(QUESTION_FORMATS);
export type QuestionFormat = z.infer<typeof questionFormatSchema>;

/** 選択式の選択肢数。全形式で共通。 */
export const CHOICES_PER_QUESTION = 4;

/** fill-in-blank の prompt で空欄を表す記号。 */
export const FILL_IN_BLANK_MARKER = "___";

/** 各形式の説明。Gemini へのプロンプトに埋め込む。 */
export const QUESTION_FORMAT_DESCRIPTIONS: Readonly<Record<QuestionFormat, string>> = {
  "meaning-to-word": `日本語の意味を prompt に示し、該当する英単語・イディオムを${CHOICES_PER_QUESTION}つの選択肢から選ばせる。`,
  "word-to-meaning": `英単語・イディオムを prompt に示し、日本語の意味を${CHOICES_PER_QUESTION}つの選択肢から選ばせる。`,
  "fill-in-blank": `英語の例文の該当箇所を ${FILL_IN_BLANK_MARKER} に置き換えて prompt に示し、空欄に入る語句を${CHOICES_PER_QUESTION}つの選択肢から選ばせる。`,
};
