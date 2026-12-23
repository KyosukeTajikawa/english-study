import type { LambdaFunctionURLResult } from "aws-lambda";
import { answerInputSchema, type AnswerResult } from "@shared/schemas/study";
import { fail, ok } from "../lib/response.js";
import { openSession } from "../lib/session.js";
import { gradeAnswer } from "../lib/study/grading.js";
import { validateJsonBody } from "../lib/validation.js";
import { createAttempt, findAttemptInDailySet } from "../repositories/attempt.js";
import { getDailySet } from "../repositories/daily-set.js";
import { getGradableQuestion, type GradableQuestion } from "../repositories/question.js";
import type { RequestContext } from "../router.js";

/**
 * 解答 API（POST /api/answer）。doc/steps/07-study-screen.md の 2。
 *
 *   0. X-Internal-Api-Key / JWT の検証 … router.ts が全ルート共通で済ませている
 *   1. getAuthenticatedUser() で userId を解決する
 *   2. Zod で入力を検証する（dailySetId は必須）
 *   3. 問題を userId スコープで取得する                 ← 無ければ 404
 *   4. セットを userId スコープで取得する               ← 無ければ 404
 *   5. セットに問題が含まれるか確かめる                 ← 無ければ 403
 *   6. 判定して Attempt を作る。重複なら最初の結果を 409 で返す
 *
 * ★ 3〜5 の所有者チェックは省略しない。Attempt.userId と question.vocabulary.userId の一致は
 *   DB 制約では保証できず、ここがアプリ側の唯一の砦になる。
 * ★ 別ユーザーのセットは「存在しない」と同じ 404 にし、ID の存在を教えない。
 */

const QUESTION_NOT_FOUND_MESSAGE = "問題が見つかりません。";
const DAILY_SET_NOT_FOUND_MESSAGE = "復習セットが見つかりません。";
const NOT_IN_DAILY_SET_MESSAGE = "この問題は今日の復習セットに含まれていません。";

export async function handleSubmitAnswer(context: RequestContext): Promise<LambdaFunctionURLResult> {
  const { db, userId } = await openSession(context);

  const input = validateJsonBody(answerInputSchema, context.body);
  if (!input.success) return input.response;
  const { questionId, dailySetId, answer } = input.data;

  const question = await getGradableQuestion(db, userId, questionId);
  if (!question) return fail(404, QUESTION_NOT_FOUND_MESSAGE);

  const dailySet = await getDailySet(db, userId, dailySetId);
  if (!dailySet) return fail(404, DAILY_SET_NOT_FOUND_MESSAGE);
  if (!dailySet.questionIds.includes(questionId)) return fail(403, NOT_IN_DAILY_SET_MESSAGE);

  const isCorrect = gradeAnswer(answer, question.answer);
  const created = await createAttempt(db, userId, { questionId, dailySetId, answer, isCorrect });
  if (created === "created") {
    return ok(toResult(question, isCorrect, false), 201);
  }

  // 二重送信・戻るボタン・通知からの再入場。Attempt は増やさず、最初の結果を返す（07 の 2-2）。
  // 本文は ok にする: 画面は「解答済み」として結果を表示すればよく、エラー扱いにしない。
  const existing = await findAttemptInDailySet(db, userId, dailySetId, questionId);
  if (!existing) {
    // 一意制約に衝突したのに見つからない。想定外なので router に 500 を返させる。
    throw new Error("conflicting attempt was not found");
  }
  return ok(toResult(question, existing.isCorrect, true), 409);
}

function toResult(question: GradableQuestion, isCorrect: boolean, isAlreadyAnswered: boolean): AnswerResult {
  return { isCorrect, correctAnswer: question.answer, explanation: question.explanation, isAlreadyAnswered };
}
