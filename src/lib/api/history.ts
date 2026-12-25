import { historyListSchema, type HistoryList, type HistoryQuery } from "@shared/schemas/study";
import { apiRequest, type ApiResult } from "../api-client";

/** 学習履歴 API（GET /api/history）の呼び出し。新しい順。 */
export function listHistory({ limit, offset }: HistoryQuery, signal?: AbortSignal): Promise<ApiResult<HistoryList>> {
  const query = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  return apiRequest(`/history?${query.toString()}`, historyListSchema, { signal });
}
