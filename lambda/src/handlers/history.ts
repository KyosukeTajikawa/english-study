import type { LambdaFunctionURLResult } from "aws-lambda";
import { historyQuerySchema } from "@shared/schemas/study";
import { ok } from "../lib/response.js";
import { openSession } from "../lib/session.js";
import { validate } from "../lib/validation.js";
import { listAttemptHistory } from "../repositories/attempt.js";
import type { RequestContext } from "../router.js";

/** 学習履歴 API（GET /api/history）。新しい順、ページング付き（doc/steps/07-study-screen.md の 6）。 */
export async function handleListHistory(context: RequestContext): Promise<LambdaFunctionURLResult> {
  const { db, userId } = await openSession(context);

  const query = validate(historyQuerySchema, context.query);
  if (!query.success) return query.response;

  return ok(await listAttemptHistory(db, userId, query.data));
}
