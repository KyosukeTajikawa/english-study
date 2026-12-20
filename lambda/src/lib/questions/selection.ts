import { MASTERY_CORRECT_COUNT, MAX_QUESTIONS_PER_VOCABULARY_PER_SET, MIN_REPEAT_INTERVAL_DAYS } from "../constants.js";

/**
 * 出題選択（doc/steps/06-question-engine.md の 2・3）。
 *
 * ★ DB アクセスを混ぜない純粋関数。引数も戻り値も素のデータにし、乱数も注入する。
 *   候補の収集・集計の取得・lastServedAt の更新は呼び出し側（ステップ8の build-daily-set.ts）の責務。
 * ★ answer / explanation はここに流さない。選択に不要で、出題 API に漏れる経路を増やすだけ。
 */

/** 選択の対象になる問題。選択に必要な列だけを持つ。 */
export interface ServableQuestion {
  id: string;
  vocabularyId: string;
  format: string;
  lastServedAt: Date | null;
}

/** 間隔条件で除外された問題。出題形式の偏りを判定するために使う。 */
export interface RecentlyServed {
  id: string;
  format: string;
  lastServedAt: Date;
}

/** 問題ごとの解答の集計（repositories/attempt.ts が DB 側で集計する）。 */
export interface AttemptStat {
  questionId: string;
  correctCount: number;
  incorrectCount: number;
  lastAnsweredAt: Date;
  isLastCorrect: boolean;
}

export interface SelectQuestionsInput<T extends ServableQuestion> {
  candidates: readonly T[];
  recentlyServed: readonly RecentlyServed[];
  attemptStats: readonly AttemptStat[];
  count: number;
  /** [0, 1) を返す乱数。テストでは決定的なものを渡す。 */
  random: () => number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** 優先度（小さいほど先に出す）。 */
const PRIORITY = {
  unserved: 0,
  lastIncorrect: 1,
  notMastered: 2,
  mastered: 3,
} as const;

type Priority = (typeof PRIORITY)[keyof typeof PRIORITY];

interface RankedCandidate<T> {
  question: T;
  priority: Priority;
  /** 定着済みの中では最終出題が古いものを先に出す。それ以外の優先度では使わない。 */
  servedAtMs: number;
  tieBreaker: number;
}

function toStatMap(attemptStats: readonly AttemptStat[]): ReadonlyMap<string, AttemptStat> {
  return new Map(attemptStats.map((stat) => [stat.questionId, stat]));
}

// ---- 間隔制御 ----

/**
 * 候補（間隔条件を満たす問題）と、除外した問題（recentlyServed）に分ける。
 *
 * 候補が0件になったら段階的に緩める。「新鮮な問題がないので出題できません」は最悪の挙動。
 *   1. 間隔条件を満たす問題
 *   2. 満たさないが、まだ一度も正解していない問題
 *   3. すべての問題
 *
 * 緩和しても recentlyServed は「間隔内に出した問題」のまま返す（形式の偏りの判定に使うため）。
 * now には「最終出題からの経過」を測る基準時刻を渡す。
 */
export function partitionByInterval<T extends ServableQuestion>(
  pool: readonly T[],
  attemptStats: readonly AttemptStat[],
  now: Date,
): { candidates: T[]; recentlyServed: RecentlyServed[] } {
  const cutoffMs = now.getTime() - MIN_REPEAT_INTERVAL_DAYS * DAY_MS;
  const isRecent = (question: T) => question.lastServedAt !== null && question.lastServedAt.getTime() > cutoffMs;

  const fresh = pool.filter((question) => !isRecent(question));
  const recent = pool.filter(isRecent);
  const recentlyServed = recent.map((question) => ({
    id: question.id,
    format: question.format,
    lastServedAt: question.lastServedAt as Date,
  }));

  return { candidates: relaxIfEmpty(fresh, recent, pool, attemptStats), recentlyServed };
}

function relaxIfEmpty<T extends ServableQuestion>(
  fresh: T[],
  recent: readonly T[],
  pool: readonly T[],
  attemptStats: readonly AttemptStat[],
): T[] {
  if (fresh.length > 0) return fresh;

  const stats = toStatMap(attemptStats);
  const neverCorrect = recent.filter((question) => (stats.get(question.id)?.correctCount ?? 0) === 0);
  if (neverCorrect.length > 0) return neverCorrect;

  return [...pool];
}

// ---- 選択 ----

function priorityOf(question: ServableQuestion, stat: AttemptStat | undefined): Priority {
  if (question.lastServedAt === null) return PRIORITY.unserved;
  if (stat && !stat.isLastCorrect) return PRIORITY.lastIncorrect;
  if ((stat?.correctCount ?? 0) < MASTERY_CORRECT_COUNT) return PRIORITY.notMastered;
  return PRIORITY.mastered;
}

function rank<T extends ServableQuestion>(
  candidates: readonly T[],
  attemptStats: readonly AttemptStat[],
  random: () => number,
): RankedCandidate<T>[] {
  const stats = toStatMap(attemptStats);
  return candidates.map((question) => {
    const priority = priorityOf(question, stats.get(question.id));
    return {
      question,
      priority,
      servedAtMs: priority === PRIORITY.mastered ? (question.lastServedAt?.getTime() ?? 0) : 0,
      tieBreaker: random(),
    };
  });
}

function countBy<T>(items: readonly T[], key: (item: T) => string): Map<string, number> {
  return items.reduce((counts, item) => counts.set(key(item), (counts.get(key(item)) ?? 0) + 1), new Map());
}

/**
 * 並び順: 優先度 → 使われていない形式 → （定着済みのみ）最終出題が古い順 → 乱数。
 * 形式の偏りの補正は同じ優先度の中でだけ効かせる（優先度を覆さない）。
 */
function compare<T extends ServableQuestion>(formatUsage: ReadonlyMap<string, number>) {
  const usageOf = (item: RankedCandidate<T>) => formatUsage.get(item.question.format) ?? 0;
  return (left: RankedCandidate<T>, right: RankedCandidate<T>): number =>
    left.priority - right.priority ||
    usageOf(left) - usageOf(right) ||
    left.servedAtMs - right.servedAtMs ||
    left.tieBreaker - right.tieBreaker;
}

function pickBest<T extends ServableQuestion>(
  remaining: readonly RankedCandidate<T>[],
  formatUsage: ReadonlyMap<string, number>,
  perVocabulary: ReadonlyMap<string, number>,
): RankedCandidate<T> | undefined {
  const allowed = remaining.filter(
    (item) => (perVocabulary.get(item.question.vocabularyId) ?? 0) < MAX_QUESTIONS_PER_VOCABULARY_PER_SET,
  );
  return [...allowed].sort(compare<T>(formatUsage))[0];
}

/**
 * 候補から count 問を選ぶ。候補が足りなければあるだけ返す（例外にしない）。
 *
 * 優先度（高い順）: 未出題 → 直近で誤答 → 未定着 → 定着済み（最終出題が古い順）。
 * 同じ優先度の中では、直近（recentlyServed）とこのセットで使われていない形式を優先し、残りは乱数。
 * 同じ単語からは1セットに MAX_QUESTIONS_PER_VOCABULARY_PER_SET 問まで。
 *
 * 1問選ぶたびに形式の使用数が変わるので、全体を一度並べるのではなく1問ずつ選ぶ。
 */
export function selectQuestions<T extends ServableQuestion>({
  candidates,
  recentlyServed,
  attemptStats,
  count,
  random,
}: SelectQuestionsInput<T>): T[] {
  let remaining = rank(candidates, attemptStats, random);
  let formatUsage = countBy(recentlyServed, (item) => item.format);
  let perVocabulary = new Map<string, number>();
  const selected: T[] = [];

  while (selected.length < count) {
    const best = pickBest(remaining, formatUsage, perVocabulary);
    if (!best) break;

    const { format, vocabularyId } = best.question;
    selected.push(best.question);
    remaining = remaining.filter((item) => item !== best);
    formatUsage = new Map(formatUsage).set(format, (formatUsage.get(format) ?? 0) + 1);
    perVocabulary = new Map(perVocabulary).set(vocabularyId, (perVocabulary.get(vocabularyId) ?? 0) + 1);
  }

  return selected;
}
