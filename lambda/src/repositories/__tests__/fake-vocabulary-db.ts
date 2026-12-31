import type { PrismaClient } from "../../lib/db.js";

/**
 * リポジトリのテスト用の、Vocabulary だけを持つ軽量なインメモリ DB。
 *
 * where 句は「列 = 値」の完全一致だけを解釈する。userId を条件に入れ忘れると
 * 別ユーザーの行まで一致するので、スコープ漏れをテストで検出できる
 * （doc/steps/04-test-foundation.md の 3）。
 */

export interface VocabularyRow {
  id: string;
  userId: string;
  word: string;
  wordType: string;
  meaning: string;
  coreImage: string | null;
  examples: unknown;
  source: string | null;
  generationFailCount: number;
  lastGenerationAttemptAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

type Where = Partial<Record<keyof VocabularyRow, unknown>>;

/** 値か、Prisma の数値演算（{ increment: n }）。 */
type UpdateData = Partial<Record<keyof VocabularyRow, unknown>>;

function isIncrement(value: unknown): value is { increment: number } {
  return typeof value === "object" && value !== null && "increment" in value;
}

function applyUpdate(row: VocabularyRow, data: UpdateData): VocabularyRow {
  const resolved = Object.fromEntries(
    Object.entries(data).map(([key, value]) => {
      if (!isIncrement(value)) return [key, value];
      return [key, Number(row[key as keyof VocabularyRow]) + value.increment];
    }),
  );
  return { ...row, ...resolved } as VocabularyRow;
}

interface FindManyArgs {
  where: Where;
  orderBy?: ReadonlyArray<Partial<Record<keyof VocabularyRow, "asc" | "desc">>>;
  take?: number;
  skip?: number;
}

function matches(row: VocabularyRow, where: Where): boolean {
  return Object.entries(where).every(([key, value]) => {
    const actual = row[key as keyof VocabularyRow];
    if (value instanceof Date && actual instanceof Date) return value.getTime() === actual.getTime();
    return actual === value;
  });
}

function compareBy(orderBy: FindManyArgs["orderBy"] = []) {
  return (left: VocabularyRow, right: VocabularyRow): number => {
    for (const order of orderBy) {
      const [key, direction] = Object.entries(order)[0] as [keyof VocabularyRow, "asc" | "desc"];
      const a = left[key] instanceof Date ? (left[key] as Date).getTime() : String(left[key]);
      const b = right[key] instanceof Date ? (right[key] as Date).getTime() : String(right[key]);
      if (a === b) continue;
      const sign = a < b ? -1 : 1;
      return direction === "asc" ? sign : -sign;
    }
    return 0;
  };
}

export function createRow(overrides: Partial<VocabularyRow> = {}): VocabularyRow {
  const createdAt = overrides.createdAt ?? new Date("2026-11-01T00:00:00.000Z");
  return {
    id: "vocabulary-1",
    userId: "user-1",
    word: "run into",
    wordType: "idiom",
    meaning: "偶然出会う",
    coreImage: null,
    examples: [],
    source: null,
    generationFailCount: 0,
    lastGenerationAttemptAt: null,
    createdAt,
    updatedAt: createdAt,
    deletedAt: null,
    ...overrides,
  };
}

export function createFakeVocabularyDb(initialRows: readonly VocabularyRow[] = []) {
  let rows: VocabularyRow[] = initialRows.map((row) => ({ ...row }));
  let sequence = 0;

  const vocabulary = {
    findMany: async ({ where, orderBy, take, skip = 0 }: FindManyArgs) => {
      const sorted = rows.filter((row) => matches(row, where)).sort(compareBy(orderBy));
      return sorted.slice(skip, take === undefined ? undefined : skip + take);
    },
    findFirst: async ({ where }: { where: Where }) => rows.find((row) => matches(row, where)) ?? null,
    count: async ({ where }: { where: Where }) => rows.filter((row) => matches(row, where)).length,
    create: async ({ data }: { data: Partial<VocabularyRow> & { userId: string } }) => {
      sequence += 1;
      const row = createRow({ ...data, id: `created-${sequence}`, createdAt: new Date() });
      rows = [...rows, row];
      return row;
    },
    updateMany: async ({ where, data }: { where: Where; data: UpdateData }) => {
      const targets = rows.filter((row) => matches(row, where));
      rows = rows.map((row) => (targets.includes(row) ? { ...applyUpdate(row, data), updatedAt: new Date() } : row));
      return { count: targets.length };
    },
  };

  return {
    db: { vocabulary } as unknown as PrismaClient,
    rows: (): readonly VocabularyRow[] => rows,
  };
}
