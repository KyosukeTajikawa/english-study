import { z } from "zod";
import { paginationQuerySchema } from "./pagination";
import { questionFormatSchema } from "./question-format";

/**
 * 解答・履歴の Zod スキーマ（doc/steps/07-study-screen.md）。
 * フロントの応答検証と Lambda の入力検証で共用する。
 */

/** 選択肢1つの長さの上限。選択肢の値をそのまま送るので、それより長いものは不正な入力。 */
export const ANSWER_MAX_LENGTH = 500;
/** cuid 等の ID の長さの上限。 */
const ID_MAX_LENGTH = 100;

function idField(label: string) {
  return z
    .string({ error: `${label}を指定してください。` })
    .min(1, { error: `${label}を指定してください。` })
    .max(ID_MAX_LENGTH, { error: `${label}の形式が正しくありません。` });
}

/**
 * POST /api/answer の本文。
 *
 * ★ dailySetId は必須。省略を許すと、PostgreSQL の NULL は一意制約で衝突しないため
 *   同じ問題に無制限に再解答できてしまう（07 の 2「解答 API の責務」）。
 * ★ answer は選択肢の「値」で送る。インデックスで送ると表示順の変化でずれる（07 の 4）。
 */
export const answerInputSchema = z.object({
  questionId: idField("問題"),
  dailySetId: idField("復習セット"),
  answer: z
    .string({ error: "選択肢を選んでください。" })
    .trim()
    .min(1, { error: "選択肢を選んでください。" })
    .max(ANSWER_MAX_LENGTH, { error: "選択肢の形式が正しくありません。" }),
});

export type AnswerInput = z.output<typeof answerInputSchema>;

/** POST /api/answer のレスポンス。解答後なので正解と解説を含めてよい。 */
export const answerResultSchema = z.object({
  isCorrect: z.boolean(),
  correctAnswer: z.string(),
  explanation: z.string(),
  /** 同じセットの同じ問題に解答済みだった（409）。isCorrect は最初の解答のもの。 */
  isAlreadyAnswered: z.boolean(),
});

export type AnswerResult = z.infer<typeof answerResultSchema>;

/**
 * 出題 API が返す問題（ステップ8で使う）。
 *
 * ★ answer と explanation を持たない。ブラウザに渡った時点で答えが見える（必須ルール 7）。
 *   z.object は定義に無いキーを落とすので、DB の行をそのまま parse しても漏れない。
 */
export const questionForClientSchema = z.object({
  id: z.string(),
  format: questionFormatSchema,
  prompt: z.string(),
  choices: z.array(z.string()),
});

export type QuestionForClient = z.infer<typeof questionForClientSchema>;

/** GET /api/history のクエリ。 */
export const historyQuerySchema = paginationQuerySchema;
export type HistoryQuery = z.output<typeof historyQuerySchema>;

/** 履歴の1件。解答済みなので正解を含めてよい。 */
export const historyItemSchema = z.object({
  id: z.string(),
  questionId: z.string(),
  vocabularyId: z.string(),
  word: z.string(),
  prompt: z.string(),
  answer: z.string(),
  correctAnswer: z.string(),
  isCorrect: z.boolean(),
  answeredAt: z.string(),
});

export type HistoryItem = z.infer<typeof historyItemSchema>;

/** GET /api/history のレスポンス。新しい順。 */
export const historyListSchema = z.object({
  items: z.array(historyItemSchema),
  total: z.number().int().min(0),
  limit: z.number().int(),
  offset: z.number().int(),
});

export type HistoryList = z.infer<typeof historyListSchema>;
