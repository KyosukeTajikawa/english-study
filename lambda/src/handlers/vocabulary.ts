import type { LambdaFunctionURLResult } from "aws-lambda";
import { vocabularyInputSchema, vocabularyListQuerySchema } from "@shared/schemas/vocabulary";
import { getAuthenticatedUser } from "../lib/auth.js";
import { getDb, type PrismaClient } from "../lib/db.js";
import { fail, ok } from "../lib/response.js";
import { validate, validateJsonBody } from "../lib/validation.js";
import {
  createVocabulary,
  deleteVocabulary,
  getVocabulary,
  listVocabularies,
  updateVocabulary,
} from "../repositories/vocabulary.js";
import type { RequestContext } from "../router.js";

/**
 * 単語帳 API（/api/vocabulary）。
 *
 * すべてのハンドラが同じ順で処理する（doc/steps/05-vocabulary.md の 2）:
 *   0. X-Internal-Api-Key / JWT の検証 … router.ts が全ルート共通で済ませている
 *   1. getAuthenticatedUser() で userId を解決する   ← 必ず最初
 *   2. Zod で入力を検証する                          ← 失敗なら 400
 *   3. userId を渡してリポジトリを呼ぶ
 *   4. レスポンスを返す
 */

const NOT_FOUND_MESSAGE = "単語が見つかりません。";

interface Session {
  db: PrismaClient;
  userId: string;
}

async function openSession(context: RequestContext): Promise<Session> {
  const db = await getDb();
  const { userId } = await getAuthenticatedUser(db, context.identity);
  return { db, userId };
}

/** ルートの :id。router はパターンに一致したときだけ呼ぶので、欠けることはない。 */
function idParam(context: RequestContext): string {
  return context.params.id ?? "";
}

/** GET /api/vocabulary */
export async function handleListVocabularies(context: RequestContext): Promise<LambdaFunctionURLResult> {
  const { db, userId } = await openSession(context);

  const query = validate(vocabularyListQuerySchema, context.query);
  if (!query.success) return query.response;

  return ok(await listVocabularies(db, userId, query.data));
}

/** GET /api/vocabulary/:id */
export async function handleGetVocabulary(context: RequestContext): Promise<LambdaFunctionURLResult> {
  const { db, userId } = await openSession(context);

  const vocabulary = await getVocabulary(db, userId, idParam(context));
  return vocabulary ? ok(vocabulary) : fail(404, NOT_FOUND_MESSAGE);
}

/** POST /api/vocabulary */
export async function handleCreateVocabulary(context: RequestContext): Promise<LambdaFunctionURLResult> {
  const { db, userId } = await openSession(context);

  const input = validateJsonBody(vocabularyInputSchema, context.body);
  if (!input.success) return input.response;

  return ok(await createVocabulary(db, userId, input.data), 201);
}

/** PUT /api/vocabulary/:id */
export async function handleUpdateVocabulary(context: RequestContext): Promise<LambdaFunctionURLResult> {
  const { db, userId } = await openSession(context);

  const input = validateJsonBody(vocabularyInputSchema, context.body);
  if (!input.success) return input.response;

  const vocabulary = await updateVocabulary(db, userId, idParam(context), input.data);
  return vocabulary ? ok(vocabulary) : fail(404, NOT_FOUND_MESSAGE);
}

/** DELETE /api/vocabulary/:id（論理削除） */
export async function handleDeleteVocabulary(context: RequestContext): Promise<LambdaFunctionURLResult> {
  const { db, userId } = await openSession(context);

  const id = idParam(context);
  const deleted = await deleteVocabulary(db, userId, id);
  return deleted ? ok({ id }) : fail(404, NOT_FOUND_MESSAGE);
}
