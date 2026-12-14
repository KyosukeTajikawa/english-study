import {
  storedVocabularySchema,
  type Vocabulary,
  type VocabularyInput,
  type VocabularyList,
  type VocabularyListQuery,
} from "@shared/schemas/vocabulary";
import type { PrismaClient } from "../lib/db.js";

/**
 * Vocabulary のデータアクセス。
 *
 * ★ すべての関数が第1引数に db、第2引数に userId を取る（CLAUDE.md の必須ルール 4）。
 *   ID だけで引く関数を作らないこと。
 * ★ 取得系は必ず deletedAt: null を条件に含める（論理削除。必須ルール 9）。
 * ★ 更新・削除は updateMany を where { id, userId, deletedAt: null } で行い、
 *   件数0を「見つからない」とする。先に取得してから更新する二段構えにしない。
 */

const VOCABULARY_SELECT = {
  id: true,
  word: true,
  wordType: true,
  meaning: true,
  coreImage: true,
  examples: true,
  source: true,
  createdAt: true,
  updatedAt: true,
} as const;

function activeScope(userId: string) {
  return { userId, deletedAt: null };
}

/** DB の行を API の形にする。壊れた行でも落ちないよう寛容に読む（スキーマ参照）。 */
function toVocabulary(row: unknown): Vocabulary {
  return storedVocabularySchema.parse(row);
}

export async function listVocabularies(
  db: PrismaClient,
  userId: string,
  { limit, offset }: VocabularyListQuery,
): Promise<VocabularyList> {
  const where = activeScope(userId);
  const [rows, total] = await Promise.all([
    db.vocabulary.findMany({
      where,
      // createdAt が同時刻の行でも並びが揺れないよう id を第2キーにする。
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit,
      skip: offset,
      select: VOCABULARY_SELECT,
    }),
    db.vocabulary.count({ where }),
  ]);
  return { items: rows.map(toVocabulary), total, limit, offset };
}

export async function getVocabulary(db: PrismaClient, userId: string, id: string): Promise<Vocabulary | null> {
  const row = await db.vocabulary.findFirst({
    where: { id, ...activeScope(userId) },
    select: VOCABULARY_SELECT,
  });
  return row ? toVocabulary(row) : null;
}

export async function createVocabulary(
  db: PrismaClient,
  userId: string,
  input: VocabularyInput,
): Promise<Vocabulary> {
  const row = await db.vocabulary.create({
    data: { ...input, examples: [...input.examples], userId },
    select: VOCABULARY_SELECT,
  });
  return toVocabulary(row);
}

/**
 * 更新する。対象が無い（別ユーザー・削除済み・存在しない）ときは null。
 *
 * ★ 生成の失敗状態をリセットする。内容を直したのに再試行されないと、
 *   その単語は永久に問題0件のままになる（doc/steps/09-scheduled-jobs.md）。
 */
export async function updateVocabulary(
  db: PrismaClient,
  userId: string,
  id: string,
  input: VocabularyInput,
): Promise<Vocabulary | null> {
  const { count } = await db.vocabulary.updateMany({
    where: { id, ...activeScope(userId) },
    data: {
      ...input,
      examples: [...input.examples],
      generationFailCount: 0,
      lastGenerationAttemptAt: null,
    },
  });
  if (count === 0) return null;
  return getVocabulary(db, userId, id);
}

/** 論理削除する。対象が無ければ false。物理削除すると学習履歴が失われる。 */
export async function deleteVocabulary(db: PrismaClient, userId: string, id: string): Promise<boolean> {
  const { count } = await db.vocabulary.updateMany({
    where: { id, ...activeScope(userId) },
    data: { deletedAt: new Date() },
  });
  return count > 0;
}

export type GenerationOutcome = "succeeded" | "failed";

/**
 * 問題生成の結果を記録する。成功で失敗回数を 0 に戻し、失敗で 1 増やす。
 * 失敗が MAX_GENERATION_FAILURES 回続いた単語は夜間バッチの対象から外れる（ステップ9）。
 *
 * ★ 日次上限による見送りは単語の責任ではないので、呼び出し側は記録しないこと。
 */
export async function recordGenerationOutcome(
  db: PrismaClient,
  userId: string,
  id: string,
  outcome: GenerationOutcome,
  attemptedAt: Date,
): Promise<void> {
  await db.vocabulary.updateMany({
    where: { id, ...activeScope(userId) },
    data: {
      generationFailCount: outcome === "succeeded" ? 0 : { increment: 1 },
      lastGenerationAttemptAt: attemptedAt,
    },
  });
}
