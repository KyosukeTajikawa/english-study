import {
  GEMINI_MAX_RETRIES,
  GEMINI_RETRY_BASE_DELAY_MS,
  GEMINI_TIMEOUT_MS,
  GEMINI_TOTAL_BUDGET_MS,
} from "../constants.js";
import { planFormats } from "../questions/formats.js";
import type { GenerateJson } from "./client.js";
import { buildQuestionPrompt, type PromptVocabulary } from "./prompt.js";
import { generatedQuestionsResponseSchema, type GeneratedQuestion } from "./schema.js";

/**
 * 1単語分の問題を生成する（doc/steps/06-question-engine.md の 4〜6）。
 *
 * 出題時のフォールバックと夜間バッチの両方から呼ぶ（DRY）。DB には触れない。
 *
 * ★ Gemini 起因の失敗では例外を投げない。不正な JSON・検証エラー・重複・API エラー・
 *   タイムアウトはすべて再試行し、尽きたら { status: "failed" } を返す。
 *   日次上限の判定（consumeBudget）が投げる DB エラーだけは握りつぶさず伝える。
 */

export interface GenerationVocabulary extends PromptVocabulary {
  id: string;
}

/** 重複判定とプロンプトに使う既存問題の要約。 */
export interface ExistingQuestion {
  format: string;
  prompt: string;
}

export interface GenerationDeps {
  generateJson: GenerateJson;
  /** Gemini を1回呼ぶ前に必ず通す。false なら上限超過。 */
  consumeBudget: () => Promise<boolean>;
  /** テストで時間を進めるために注入する。 */
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

export type GenerationResult =
  | { status: "generated"; questions: GeneratedQuestion[] }
  | { status: "budget-exceeded" }
  | { status: "failed" };

type AttemptOutcome = { ok: true; questions: GeneratedQuestion[] } | { ok: false; reason: string };

export async function generateQuestionsForVocabulary(
  vocabulary: GenerationVocabulary,
  existingQuestions: readonly ExistingQuestion[],
  count: number,
  deps: GenerationDeps,
): Promise<GenerationResult> {
  if (count <= 0) return { status: "generated", questions: [] };

  const now = deps.now ?? Date.now;
  const sleep = deps.sleep ?? defaultSleep;
  const prompt = buildQuestionPrompt({
    vocabulary,
    // ["word-to-meaning", "fill-in-blank"]のオブジェクトで、既存の問題が少ない形式から順に割り振る。未知の形式（古いデータ等）は数えない。
    formats: planFormats(
      existingQuestions.map((question) => question.format),
      count,
    ),
    // promptはprompt: "She ___ the door quietly."のように、問題ごとに変わる文にする。単語や意味をそのままpromptにすると、同じ単語の問題がすべて同じpromptになり、重複チェックで全部弾かれる。
    existingPrompts: existingQuestions.map((question) => question.prompt),
  });
  const existingKeys = new Set(existingQuestions.map((question) => normalizePrompt(question.prompt)));
  const startedAt = now();

  for (let attempt = 0; attempt <= GEMINI_MAX_RETRIES; attempt += 1) {
    if (attempt > 0) await sleep(GEMINI_RETRY_BASE_DELAY_MS * 2 ** (attempt - 1));

    // ★ 個々のタイムアウトだけでなく合計時間で打ち切る。ブラウザが待つ経路で粘りすぎない。
    const remainingMs = GEMINI_TOTAL_BUDGET_MS - (now() - startedAt);
    if (remainingMs <= 0) break;

    if (!(await deps.consumeBudget())) return { status: "budget-exceeded" };

    const outcome = await attemptGeneration(deps.generateJson, prompt, Math.min(GEMINI_TIMEOUT_MS, remainingMs), {
      existingKeys,
      count,
    });
    if (outcome.ok) return { status: "generated", questions: outcome.questions };

    console.warn("question generation attempt failed", {
      vocabularyId: vocabulary.id,
      attempt: attempt + 1,
      reason: outcome.reason,
    });
  }

  return { status: "failed" };
}

async function attemptGeneration(
  generateJson: GenerateJson,
  prompt: string,
  timeoutMs: number,
  { existingKeys, count }: { existingKeys: ReadonlySet<string>; count: number },
): Promise<AttemptOutcome> {
  let text: string;
  try {
    text = await callWithTimeout(generateJson, prompt, timeoutMs);
  } catch (cause) {
    return { ok: false, reason: `request failed: ${describeError(cause)}` };
  }

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, reason: "response is not valid JSON" };
  }

  const parsed = generatedQuestionsResponseSchema.safeParse(json);
  if (!parsed.success) {
    return { ok: false, reason: `invalid response: ${summarizeIssues(parsed.error.issues)}` };
  }

  const fresh = dropDuplicates(parsed.data.questions, existingKeys).slice(0, count);
  if (fresh.length === 0) {
    return { ok: false, reason: "every question duplicates an existing one" };
  }
  return { ok: true, questions: fresh };
}

/** 既存問題と、同じ応答内で先に出た問題の両方と重複するものを除く。 */
function dropDuplicates(
  questions: readonly GeneratedQuestion[],
  existingKeys: ReadonlySet<string>,
): GeneratedQuestion[] {
  const { kept } = questions.reduce<{ kept: GeneratedQuestion[]; seen: ReadonlySet<string> }>(
    ({ kept: acc, seen }, question) => {
      const key = normalizePrompt(question.prompt);
      if (seen.has(key)) return { kept: acc, seen };
      return { kept: [...acc, question], seen: new Set([...seen, key]) };
    },
    { kept: [], seen: existingKeys },
  );
  return kept;
}

/** 大文字小文字と空白の違いは同じ問題とみなす。 */
function normalizePrompt(prompt: string): string {
  return prompt.trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * タイムアウト付きで呼ぶ。時間切れでは AbortSignal で SDK にも中断を伝える。
 * SDK が中断に応じなくても待ち続けないよう、Promise.race でも打ち切る。
 */
function callWithTimeout(generateJson: GenerateJson, prompt: string, timeoutMs: number): Promise<string> {
  const controller = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error(`timeout after ${timeoutMs}ms`));
    }, timeoutMs);
  });
  return Promise.race([generateJson(prompt, controller.signal), timeout]).finally(() => clearTimeout(timer));
}

/** ログが長くなりすぎないよう、先頭の数件だけを残す。 */
const MAX_LOGGED_ISSUES = 3;

function summarizeIssues(issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>): string {
  return issues
    .slice(0, MAX_LOGGED_ISSUES)
    .map((issue) => `${issue.path.map(String).join(".")}: ${issue.message}`)
    .join("; ");
}

function describeError(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
