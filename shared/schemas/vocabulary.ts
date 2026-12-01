import { z } from "zod";

/**
 * 単語帳の Zod スキーマ。フロントのフォーム検証と Lambda の入力検証で共用する
 * （doc/steps/05-vocabulary.md の 3）。型は z.infer で導出し、二重に書かない。
 */

export const WORD_MAX_LENGTH = 100;
export const MEANING_MAX_LENGTH = 500;
export const CORE_IMAGE_MAX_LENGTH = 500;
export const SOURCE_MAX_LENGTH = 200;
export const EXAMPLE_MAX_LENGTH = 300;
export const EXAMPLES_MAX_COUNT = 5;

/** 一覧の1ページあたりの件数の既定値と上限。上限が無いと不要に重いクエリを許す。 */
export const LIST_LIMIT_DEFAULT = 20;
export const LIST_LIMIT_MAX = 100;

export const WORD_TYPES = ["word", "idiom"] as const;
export const wordTypeSchema = z.enum(WORD_TYPES, { error: "種別を選んでください。" });
export type WordType = z.infer<typeof wordTypeSchema>;

function requiredText(label: string, maxLength: number) {
  return z
    .string({ error: `${label}を入力してください。` })
    .trim()
    .min(1, { error: `${label}を入力してください。` })
    .max(maxLength, { error: `${label}は${maxLength}文字以内で入力してください。` });
}

/**
 * 任意の自由記述。トリム後の空文字は null に正規化する。
 * DB に "" と null が混在すると、絞り込み条件が二重になるため。
 */
function optionalText(label: string, maxLength: number) {
  return z
    .string({ error: `${label}の形式が正しくありません。` })
    .trim()
    .max(maxLength, { error: `${label}は${maxLength}文字以内で入力してください。` })
    .nullish()
    .transform((value) => (value ? value : null));
}

/** POST / PUT /api/vocabulary の本文。 */
export const vocabularyInputSchema = z.object({
  word: requiredText("単語・イディオム", WORD_MAX_LENGTH),
  wordType: wordTypeSchema,
  meaning: requiredText("意味", MEANING_MAX_LENGTH),
  coreImage: optionalText("コアイメージ", CORE_IMAGE_MAX_LENGTH),
  examples: z
    .array(requiredText("例文", EXAMPLE_MAX_LENGTH), { error: "例文の形式が正しくありません。" })
    .max(EXAMPLES_MAX_COUNT, { error: `例文は${EXAMPLES_MAX_COUNT}件までです。` })
    .default([]),
  source: optionalText("出典", SOURCE_MAX_LENGTH),
});

/** フォームが組み立てる値（正規化前）。 */
export type VocabularyFormInput = z.input<typeof vocabularyInputSchema>;
/** 検証・正規化済みの入力。リポジトリにはこちらを渡す。 */
export type VocabularyInput = z.output<typeof vocabularyInputSchema>;

/** GET /api/vocabulary のクエリ。値は文字列で届くので数値に変換する。 */
export const vocabularyListQuerySchema = z.object({
  limit: z.coerce
    .number({ error: "limit は数値で指定してください。" })
    .int({ error: "limit は整数で指定してください。" })
    .min(1, { error: "limit は1以上で指定してください。" })
    .max(LIST_LIMIT_MAX, { error: `limit は${LIST_LIMIT_MAX}以下で指定してください。` })
    .default(LIST_LIMIT_DEFAULT),
  offset: z.coerce
    .number({ error: "offset は数値で指定してください。" })
    .int({ error: "offset は整数で指定してください。" })
    .min(0, { error: "offset は0以上で指定してください。" })
    .default(0),
});

export type VocabularyListQuery = z.output<typeof vocabularyListQuerySchema>;

/** API が返す単語。ブラウザ側でも応答の検証に使う。 */
export const vocabularySchema = z.object({
  id: z.string(),
  word: z.string(),
  wordType: wordTypeSchema,
  meaning: z.string(),
  coreImage: z.string().nullable(),
  examples: z.array(z.string()),
  source: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type Vocabulary = z.infer<typeof vocabularySchema>;

/** GET /api/vocabulary のレスポンス。 */
export const vocabularyListSchema = z.object({
  items: z.array(vocabularySchema),
  total: z.number().int().min(0),
  limit: z.number().int(),
  offset: z.number().int(),
});

export type VocabularyList = z.infer<typeof vocabularyListSchema>;

/**
 * DB から読んだ行を API の形に変換する。
 *
 * ★ 壊れた行（JSON カラムの中身が想定外など）でアプリ全体を落とさないよう、
 *   読み出し側は寛容にする。書き込み側の検証は vocabularyInputSchema が担う。
 *   定義に無い列（userId / deletedAt 等）はここで落ちる。
 */
export const storedVocabularySchema = z.object({
  id: z.string(),
  word: z.string(),
  wordType: wordTypeSchema.catch("word"),
  meaning: z.string(),
  coreImage: z.string().nullable(),
  examples: z
    .array(z.unknown())
    .catch([])
    .transform((values) => values.filter((value): value is string => typeof value === "string")),
  source: z.string().nullable(),
  createdAt: z.date().transform((date) => date.toISOString()),
  updatedAt: z.date().transform((date) => date.toISOString()),
});
