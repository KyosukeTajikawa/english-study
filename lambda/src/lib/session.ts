import { getAuthenticatedUser } from "./auth.js";
import { getDb, type PrismaClient } from "./db.js";
import type { RequestContext } from "../router.js";

/**
 * HTTP ハンドラの冒頭処理。DB を開き、検証済みの利用者の userId を解決する。
 * ★ 必ず入力検証やリポジトリ呼び出しより前に呼ぶ（必須ルール 1 の③）。
 */
export interface Session {
  db: PrismaClient;
  userId: string;
}

export async function openSession(context: RequestContext): Promise<Session> {
  const db = await getDb();
  const { userId } = await getAuthenticatedUser(db, context.identity);
  return { db, userId };
}
