import { z } from "zod";
import {
  vocabularyListSchema,
  vocabularySchema,
  type Vocabulary,
  type VocabularyFormInput,
  type VocabularyList,
} from "@shared/schemas/vocabulary";
import type { VocabularyDeletedData } from "@shared/types";
import { apiRequest, type ApiResult } from "../api-client";

/** 単語帳 API（/api/vocabulary）の呼び出し。 */

const deletedSchema = z.object({ id: z.string() });

function itemPath(id: string): string {
  return `/vocabulary/${encodeURIComponent(id)}`;
}

export function listVocabularies(
  { limit, offset }: { limit: number; offset: number },
  signal?: AbortSignal,
): Promise<ApiResult<VocabularyList>> {
  const query = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  return apiRequest(`/vocabulary?${query.toString()}`, vocabularyListSchema, { signal });
}

export function getVocabulary(id: string, signal?: AbortSignal): Promise<ApiResult<Vocabulary>> {
  return apiRequest(itemPath(id), vocabularySchema, { signal });
}

export function createVocabulary(input: VocabularyFormInput): Promise<ApiResult<Vocabulary>> {
  return apiRequest("/vocabulary", vocabularySchema, { method: "POST", body: input });
}

export function updateVocabulary(id: string, input: VocabularyFormInput): Promise<ApiResult<Vocabulary>> {
  return apiRequest(itemPath(id), vocabularySchema, { method: "PUT", body: input });
}

export function deleteVocabulary(id: string): Promise<ApiResult<VocabularyDeletedData>> {
  return apiRequest(itemPath(id), deletedSchema, { method: "DELETE" });
}
