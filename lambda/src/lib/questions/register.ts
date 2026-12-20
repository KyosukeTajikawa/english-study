import { listQuestionSummaries, saveGeneratedQuestions } from "../../repositories/question.js";
import { recordGenerationOutcome } from "../../repositories/vocabulary.js";
import type { PrismaClient } from "../db.js";
import { tryConsumeGeminiBudget } from "../gemini/budget.js";
import type { GenerateJson } from "../gemini/client.js";
import { generateQuestionsForVocabulary, type GenerationVocabulary } from "../gemini/generate.js";

/**
 * 1単語分の問題を生成して保存する（生成 → 保存 → 結果の記録）。
 *
 * 出題時のフォールバック（ステップ8）と夜間バッチ（ステップ9）の共通の入口。
 * 生成そのもの（generate.ts）は DB に触れないので、DB とつなぐのはここだけ。
 *
 * ★ Gemini 起因の失敗は例外にせず status で返す。DB のエラーはそのまま伝える。
 */

export interface RegisterDeps {
  generateJson: GenerateJson;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

export type RegisterResult = { status: "saved"; count: number } | { status: "budget-exceeded" } | { status: "failed" };

export async function generateAndSaveQuestions(
  db: PrismaClient,
  userId: string,
  vocabulary: GenerationVocabulary,
  count: number,
  deps: RegisterDeps,
): Promise<RegisterResult> {
  if (count <= 0) return { status: "saved", count: 0 };

  const now = deps.now ?? Date.now;
  const existing = await listQuestionSummaries(db, userId, vocabulary.id);
  const result = await generateQuestionsForVocabulary(vocabulary, existing, count, {
    ...deps,
    consumeBudget: () => tryConsumeGeminiBudget(db, userId, new Date(now())),
  });

  if (result.status === "budget-exceeded") return result;

  const finishedAt = new Date(now());
  if (result.status === "failed") {
    await recordGenerationOutcome(db, userId, vocabulary.id, "failed", finishedAt);
    return result;
  }

  const saved = await saveGeneratedQuestions(db, userId, vocabulary.id, result.questions, finishedAt);
  await recordGenerationOutcome(db, userId, vocabulary.id, "succeeded", finishedAt);
  return { status: "saved", count: saved };
}
