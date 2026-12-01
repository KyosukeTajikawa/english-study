import type { LambdaFunctionURLResult } from "aws-lambda";
import { z } from "zod";
import { fail } from "./response.js";

/**
 * 入力検証の共通処理。失敗はフィールド別エラー付きの 400 にする
 * （doc/steps/05-vocabulary.md の 2「すべての HTTP ハンドラの共通の型」の 2）。
 */

export type ValidationResult<T> =
  | { success: true; data: T }
  | { success: false; response: LambdaFunctionURLResult };

const INVALID_INPUT_MESSAGE = "入力内容に誤りがあります。";
const INVALID_BODY_MESSAGE = "リクエストの形式が正しくありません。";

/** 値をスキーマで検証する。 */
export function validate<S extends z.ZodType>(schema: S, value: unknown): ValidationResult<z.output<S>> {
  const result = schema.safeParse(value);
  if (result.success) {
    return { success: true, data: result.data };
  }
  const { fieldErrors } = z.flattenError(result.error);
  return { success: false, response: fail(400, INVALID_INPUT_MESSAGE, toFields(fieldErrors)) };
}

/** JSON の本文を読んでからスキーマで検証する。本文が無い・壊れているときも 400。 */
export function validateJsonBody<S extends z.ZodType>(
  schema: S,
  body: string | undefined,
): ValidationResult<z.output<S>> {
  if (body === undefined) {
    return { success: false, response: fail(400, INVALID_BODY_MESSAGE) };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return { success: false, response: fail(400, INVALID_BODY_MESSAGE) };
  }
  return validate(schema, parsed);
}

/** flattenError の結果から、値が undefined のキーを取り除く。 */
function toFields(fieldErrors: Record<string, string[] | undefined>): Record<string, string[]> {
  return Object.fromEntries(
    Object.entries(fieldErrors).filter((entry): entry is [string, string[]] => entry[1] !== undefined),
  );
}
