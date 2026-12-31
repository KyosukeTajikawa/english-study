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

/**
 * 各形式の説明。Gemini へのプロンプトに埋め込む。
 *
 * ★ prompt は問題ごとに変わる文にさせる。単語や意味をそのまま prompt にすると、
 *   同じ単語の問題がすべて同じ prompt になり、重複チェックで全部弾かれる。
 */
export const QUESTION_FORMAT_DESCRIPTIONS: Readonly<Record<QuestionFormat, string>> = {
  "meaning-to-word": `その単語・イディオムが当てはまる場面や意味を日本語の文で prompt に示し、該当する英単語・イディオムを${CHOICES_PER_QUESTION}つの選択肢から選ばせる。`,
  "word-to-meaning": `その単語・イディオムを使った英文を prompt に示し、その文脈での日本語の意味を${CHOICES_PER_QUESTION}つの選択肢から選ばせる。`,
  "fill-in-blank": `その単語・イディオムを使った英文の該当箇所を ${FILL_IN_BLANK_MARKER} に置き換えて prompt に示し、空欄に入る語句を${CHOICES_PER_QUESTION}つの選択肢から選ばせる。`,
};

/**
 * 生成する問題の形式を決める。既存の問題が少ない形式から順に割り振る。
 * 同数のときは QUESTION_FORMATS の並び順。未知の形式（古いデータ等）は数えない。
 */
export function planFormats(existingFormats: readonly string[], count: number): QuestionFormat[] {
  const counts = new Map<QuestionFormat, number>(QUESTION_FORMATS.map((format) => [format, 0]));
  for (const format of existingFormats) {
    const current = counts.get(format as QuestionFormat);
    if (current !== undefined) counts.set(format as QuestionFormat, current + 1);
  }

  const planned: QuestionFormat[] = [];
  for (let index = 0; index < count; index += 1) {
    const next = leastUsedFormat(counts);
    planned.push(next);
    counts.set(next, (counts.get(next) ?? 0) + 1);
  }
  return planned;
}

function leastUsedFormat(counts: ReadonlyMap<QuestionFormat, number>): QuestionFormat {
  return QUESTION_FORMATS.reduce((least, format) =>
    (counts.get(format) ?? 0) < (counts.get(least) ?? 0) ? format : least,
  );
}
