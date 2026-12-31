import { describe, expect, it } from "vitest";
import { MASTERY_CORRECT_COUNT, MAX_QUESTIONS_PER_VOCABULARY_PER_SET, MIN_REPEAT_INTERVAL_DAYS } from "../../constants.js";
import {
  partitionByInterval,
  selectQuestions,
  type AttemptStat,
  type RecentlyServed,
  type ServableQuestion,
} from "../selection.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-12-20T09:00:00.000Z");

function daysAgo(days: number): Date {
  return new Date(NOW.getTime() - days * DAY_MS);
}

let sequence = 0;
function question(overrides: Partial<ServableQuestion> = {}): ServableQuestion {
  sequence += 1;
  return {
    id: `question-${sequence}`,
    vocabularyId: `vocabulary-${sequence}`,
    format: "word-to-meaning",
    lastServedAt: null,
    ...overrides,
  };
}

function stat(questionId: string, overrides: Partial<AttemptStat> = {}): AttemptStat {
  return {
    questionId,
    correctCount: 1,
    incorrectCount: 0,
    lastAnsweredAt: daysAgo(10),
    isLastCorrect: true,
    ...overrides,
  };
}

/** 決定的な乱数。与えた値を順に返し、尽きたら 0。 */
function sequenceRandom(values: readonly number[]): () => number {
  let index = 0;
  return () => values[index++] ?? 0;
}

const ZERO_RANDOM = () => 0;

function select(
  candidates: readonly ServableQuestion[],
  {
    recentlyServed = [] as readonly RecentlyServed[],
    attemptStats = [] as readonly AttemptStat[],
    count = 10,
    random = ZERO_RANDOM,
  } = {},
) {
  return selectQuestions({ candidates, recentlyServed, attemptStats, count, random });
}

const ids = (questions: readonly ServableQuestion[]) => questions.map((item) => item.id);

describe("selectQuestions", () => {
  it("returns an empty array without throwing when there are no candidates", () => {
    expect(select([])).toEqual([]);
  });

  it("returns an empty array when no questions are requested", () => {
    expect(select([question()], { count: 0 })).toEqual([]);
  });

  it("returns every candidate when there are fewer than requested", () => {
    // Arrange
    const candidates = [question(), question(), question()];

    // Act
    const result = select(candidates, { count: 10 });

    // Assert
    expect(ids(result).sort()).toEqual(ids(candidates).sort());
  });

  it("returns exactly the requested number when there are more candidates", () => {
    const candidates = Array.from({ length: 8 }, () => question());

    expect(select(candidates, { count: 5 })).toHaveLength(5);
  });

  it("puts never-served questions first", () => {
    // Arrange
    const served = question({ lastServedAt: daysAgo(30) });
    const unserved = question({ lastServedAt: null });
    const attemptStats = [stat(served.id, { isLastCorrect: false, correctCount: 0, incorrectCount: 1 })];

    // Act
    const result = select([served, unserved], { attemptStats, count: 1 });

    // Assert
    expect(ids(result)).toEqual([unserved.id]);
  });

  it("puts a question answered wrong last time before one answered right", () => {
    const answeredRight = question({ lastServedAt: daysAgo(30) });
    const answeredWrong = question({ lastServedAt: daysAgo(10) });
    const attemptStats = [
      stat(answeredRight.id, { correctCount: 1, isLastCorrect: true }),
      stat(answeredWrong.id, { correctCount: 3, incorrectCount: 1, isLastCorrect: false }),
    ];

    const result = select([answeredRight, answeredWrong], { attemptStats, count: 1 });

    expect(ids(result)).toEqual([answeredWrong.id]);
  });

  it("puts mastered questions after not-yet-mastered ones", () => {
    const mastered = question({ lastServedAt: daysAgo(60) });
    const learning = question({ lastServedAt: daysAgo(8) });
    const attemptStats = [
      stat(mastered.id, { correctCount: MASTERY_CORRECT_COUNT }),
      stat(learning.id, { correctCount: MASTERY_CORRECT_COUNT - 1 }),
    ];

    const result = select([mastered, learning], { attemptStats, count: 1 });

    expect(ids(result)).toEqual([learning.id]);
  });

  it("treats a served but never answered question as not yet mastered", () => {
    const mastered = question({ lastServedAt: daysAgo(60) });
    const abandoned = question({ lastServedAt: daysAgo(8) });
    const attemptStats = [stat(mastered.id, { correctCount: MASTERY_CORRECT_COUNT })];

    const result = select([mastered, abandoned], { attemptStats, count: 1 });

    expect(ids(result)).toEqual([abandoned.id]);
  });

  it("among mastered questions, prefers the one served longest ago", () => {
    const servedRecently = question({ lastServedAt: daysAgo(10) });
    const servedLongAgo = question({ lastServedAt: daysAgo(40) });
    const attemptStats = [
      stat(servedRecently.id, { correctCount: MASTERY_CORRECT_COUNT }),
      stat(servedLongAgo.id, { correctCount: MASTERY_CORRECT_COUNT }),
    ];

    const result = select([servedRecently, servedLongAgo], { attemptStats, count: 1 });

    expect(ids(result)).toEqual([servedLongAgo.id]);
  });

  it("breaks ties within the same priority by the injected random numbers", () => {
    const first = question();
    const second = question();
    const third = question();

    const pickSecond = select([first, second, third], { count: 1, random: sequenceRandom([0.9, 0.1, 0.5]) });
    const pickThird = select([first, second, third], { count: 1, random: sequenceRandom([0.9, 0.5, 0.1]) });

    expect(ids(pickSecond)).toEqual([second.id]);
    expect(ids(pickThird)).toEqual([third.id]);
  });

  it("is deterministic for the same random numbers", () => {
    const candidates = Array.from({ length: 12 }, () => question());
    const values = candidates.map((_, index) => ((index * 7) % 12) / 12);

    const first = select(candidates, { count: 6, random: sequenceRandom(values) });
    const second = select(candidates, { count: 6, random: sequenceRandom(values) });

    expect(ids(first)).toEqual(ids(second));
  });

  it(`never takes more than ${MAX_QUESTIONS_PER_VOCABULARY_PER_SET} questions from the same vocabulary`, () => {
    // Arrange: 単語1件に問題が10問ある（単語を1件しか登録していない状態）
    const candidates = Array.from({ length: 10 }, () => question({ vocabularyId: "only-vocabulary" }));

    // Act
    const result = select(candidates, { count: 10 });

    // Assert
    expect(result).toHaveLength(MAX_QUESTIONS_PER_VOCABULARY_PER_SET);
  });

  it("fills the set from other vocabularies when one vocabulary hits the limit", () => {
    const crowded = Array.from({ length: 5 }, () => question({ vocabularyId: "crowded" }));
    const other = question({ vocabularyId: "other", lastServedAt: daysAgo(30) });

    const result = select([...crowded, other], { count: 3 });

    expect(result.filter((item) => item.vocabularyId === "crowded")).toHaveLength(
      MAX_QUESTIONS_PER_VOCABULARY_PER_SET,
    );
    expect(ids(result)).toContain(other.id);
  });

  it("avoids the formats that were served recently", () => {
    // Arrange: 直近は word-to-meaning ばかり出している
    const sameFormat = question({ format: "word-to-meaning" });
    const otherFormat = question({ format: "fill-in-blank" });
    const recentlyServed: RecentlyServed[] = [
      { id: "old-1", format: "word-to-meaning", lastServedAt: daysAgo(1) },
      { id: "old-2", format: "word-to-meaning", lastServedAt: daysAgo(2) },
    ];

    // Act: 乱数では sameFormat が選ばれる並びにしておく
    const result = select([sameFormat, otherFormat], {
      recentlyServed,
      count: 1,
      random: sequenceRandom([0.1, 0.9]),
    });

    // Assert
    expect(ids(result)).toEqual([otherFormat.id]);
  });

  it("spreads the formats within a set", () => {
    const formats = ["meaning-to-word", "word-to-meaning", "fill-in-blank"];
    // 乱数だけなら word-to-meaning が上位を独占する並びにする
    const candidates = formats.flatMap((format) =>
      Array.from({ length: 3 }, () => question({ format })),
    );
    const random = sequenceRandom(candidates.map((item) => (item.format === "word-to-meaning" ? 0 : 0.5)));

    const result = select(candidates, { count: 3, random });

    expect(result.map((item) => item.format).sort()).toEqual([...formats].sort());
  });

  it("does not let format balancing override the priority", () => {
    const unservedSameFormat = question({ format: "word-to-meaning" });
    const servedOtherFormat = question({ format: "fill-in-blank", lastServedAt: daysAgo(30) });
    const recentlyServed: RecentlyServed[] = [
      { id: "old-1", format: "word-to-meaning", lastServedAt: daysAgo(1) },
    ];

    const result = select([unservedSameFormat, servedOtherFormat], { recentlyServed, count: 1 });

    expect(ids(result)).toEqual([unservedSameFormat.id]);
  });

  it("does not mutate its inputs", () => {
    const candidates = [question(), question({ lastServedAt: daysAgo(30) })];
    const snapshot = structuredClone(candidates);

    select(candidates, { count: 1 });

    expect(candidates).toEqual(snapshot);
  });

  it("keeps extra fields of the candidates", () => {
    const candidate = { ...question(), extra: "kept" };

    const [result] = selectQuestions({
      candidates: [candidate],
      recentlyServed: [],
      attemptStats: [],
      count: 1,
      random: ZERO_RANDOM,
    });

    expect(result).toEqual(candidate);
  });
});

describe("partitionByInterval", () => {
  const withinInterval = daysAgo(MIN_REPEAT_INTERVAL_DAYS - 1);
  const beyondInterval = daysAgo(MIN_REPEAT_INTERVAL_DAYS + 1);

  it(`excludes questions served within the last ${MIN_REPEAT_INTERVAL_DAYS} days`, () => {
    // Arrange
    const recent = question({ lastServedAt: withinInterval });
    const old = question({ lastServedAt: beyondInterval });
    const unserved = question({ lastServedAt: null });

    // Act
    const { candidates, recentlyServed } = partitionByInterval([recent, old, unserved], [], NOW);

    // Assert
    expect(ids(candidates).sort()).toEqual([old.id, unserved.id].sort());
    expect(recentlyServed).toEqual([{ id: recent.id, format: recent.format, lastServedAt: withinInterval }]);
  });

  it("treats a question served exactly at the interval boundary as available again", () => {
    const boundary = question({ lastServedAt: daysAgo(MIN_REPEAT_INTERVAL_DAYS) });

    const { candidates } = partitionByInterval([boundary], [], NOW);

    expect(ids(candidates)).toEqual([boundary.id]);
  });

  it("falls back to recently served questions never answered correctly when nothing is fresh", () => {
    const answeredRight = question({ lastServedAt: withinInterval });
    const answeredWrong = question({ lastServedAt: withinInterval });
    const abandoned = question({ lastServedAt: withinInterval });
    const attemptStats = [
      stat(answeredRight.id, { correctCount: 1 }),
      stat(answeredWrong.id, { correctCount: 0, incorrectCount: 2, isLastCorrect: false }),
    ];

    const { candidates, recentlyServed } = partitionByInterval(
      [answeredRight, answeredWrong, abandoned],
      attemptStats,
      NOW,
    );

    expect(ids(candidates).sort()).toEqual([answeredWrong.id, abandoned.id].sort());
    expect(recentlyServed).toHaveLength(3);
  });

  it("falls back to every question when all recent ones have been answered correctly", () => {
    const pool = [question({ lastServedAt: withinInterval }), question({ lastServedAt: withinInterval })];
    const attemptStats = pool.map((item) => stat(item.id, { correctCount: 1 }));

    const { candidates } = partitionByInterval(pool, attemptStats, NOW);

    expect(ids(candidates).sort()).toEqual(ids(pool).sort());
  });

  it("does not relax the interval while at least one fresh question exists", () => {
    const fresh = question({ lastServedAt: null });
    const recentWrong = question({ lastServedAt: withinInterval });
    const attemptStats = [stat(recentWrong.id, { correctCount: 0, isLastCorrect: false })];

    const { candidates } = partitionByInterval([fresh, recentWrong], attemptStats, NOW);

    expect(ids(candidates)).toEqual([fresh.id]);
  });

  it("returns empty lists for an empty pool", () => {
    expect(partitionByInterval([], [], NOW)).toEqual({ candidates: [], recentlyServed: [] });
  });
});
