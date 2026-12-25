import { answerResultSchema, type AnswerInput, type AnswerResult } from "@shared/schemas/study";
import { apiRequest, type ApiResult } from "../api-client";

/**
 * 解答 API（POST /api/answer）の呼び出し。Lambda 側は lambda/src/handlers/answer.ts。
 *
 * ★ answer には選択肢の「値」を送る。インデックスで送ると、表示順を変えたときにずれる。
 * ★ 出題を取得するクライアントはここに作らない。出題は復習経路（ステップ8の
 *   src/lib/api/review.ts）に一本化する（doc/steps/07-study-screen.md）。
 */
export function submitAnswer(input: AnswerInput): Promise<ApiResult<AnswerResult>> {
  return apiRequest("/answer", answerResultSchema, { method: "POST", body: input });
}
