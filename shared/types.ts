/**
 * フロントエンド（src/）と Lambda（lambda/src/）で共有する型。
 *
 * Prisma が生成する型をここに再輸出しないこと。DB のカラムをそのまま
 * ブラウザに晒さないよう、API の境界用の型を別に定義する。
 *
 * 入力検証を伴うものは shared/schemas/ に Zod スキーマとして置き、
 * 型は z.infer で導出する（同じ制約を二度書かない）。
 */

import type { AnswerResult, HistoryList } from "./schemas/study";
import type { UserProfile } from "./schemas/user";
import type { Vocabulary, VocabularyList } from "./schemas/vocabulary";

/** すべての API レスポンスはこの形を取る。 */
export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

export interface ApiSuccess<T> {
  ok: true;
  data: T;
}

export interface ApiFailure {
  ok: false;
  error: ApiError;
}

export interface ApiError {
  /** 利用者に見せてよいメッセージ。内部情報を含めない。 */
  message: string;
  /** 入力検証に失敗したときのフィールド別エラー。 */
  fields?: Record<string, string[]>;
}

/** GET /api/health のレスポンス。疎通確認専用。 */
export interface HealthData {
  status: "ok";
  region: string;
  runtime: string;
  timestamp: string;
}

/** GET /api/me のレスポンス。ログイン中のユーザー。 */
export type MeData = UserProfile;

/** GET / POST / PUT /api/vocabulary(/:id) のレスポンス。単語1件。 */
export type VocabularyData = Vocabulary;

/** GET /api/vocabulary のレスポンス。ページネーション付きの一覧。 */
export type VocabularyListData = VocabularyList;

/** DELETE /api/vocabulary/:id のレスポンス。 */
export interface VocabularyDeletedData {
  id: string;
}

/** POST /api/answer のレスポンス。201（記録した）/ 409（解答済み。最初の結果）で同じ形。 */
export type AnswerData = AnswerResult;

/** GET /api/history のレスポンス。新しい順、ページネーション付き。 */
export type HistoryListData = HistoryList;

/**
 * 出題 API（ステップ8）が返す問題。answer と explanation を持たない。
 * 定義は shared/schemas/study.ts の questionForClientSchema。
 */
export type { QuestionForClient } from "./schemas/study";
