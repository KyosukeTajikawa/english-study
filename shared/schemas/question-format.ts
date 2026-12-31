import { z } from "zod";

/**
 * 出題形式（doc/steps/06-question-engine.md「着手前に確定すること」）。
 * フロントの問題表示と Lambda の生成・出題で共用するため shared に置く。
 * 生成用の説明文や割り振りは lambda/src/lib/questions/formats.ts。
 */

export const QUESTION_FORMATS = ["meaning-to-word", "word-to-meaning", "fill-in-blank"] as const;

export const questionFormatSchema = z.enum(QUESTION_FORMATS);
export type QuestionFormat = z.infer<typeof questionFormatSchema>;
