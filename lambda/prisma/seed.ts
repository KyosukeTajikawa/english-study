import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createPrismaClient, type PrismaClient } from "../src/lib/db.js";

/**
 * 開発用のシード。`npm run db:seed`（prisma db seed）で実行する。
 *
 * ★ べき等にしてある。行は固定の ID で upsert するので、何度流しても増えない。
 * ★ 対話型の $transaction() を使っている。pooled + WebSocket の接続設定が
 *   正しくないとここで失敗するため、ステップ8の前提（トランザクションが動くこと）の
 *   確認も兼ねる（HTTP モードでは "Transactions are not supported" になる）。
 *
 * 接続先は pooled の DATABASE_URL（Lambda と同じ経路）。
 */

/** シードのユーザー。自分のログイン用メールにすると、画面からシードの単語が見える。 */
const SEED_USER_EMAIL = (process.env.SEED_USER_EMAIL ?? "seed@example.com").toLowerCase();

const SEED_VOCABULARIES = [
  {
    id: "seed-vocabulary-run-into",
    word: "run into",
    wordType: "idiom",
    meaning: "偶然出会う／（問題などに）ぶつかる",
    coreImage: "進んでいる途中で何かに突き当たる",
    // 例文は文字列の配列（shared/schemas/vocabulary.ts）。
    examples: ["I ran into an old friend at the station.", "We ran into a problem with the server."],
    source: "シード",
  },
  {
    id: "seed-vocabulary-meticulous",
    word: "meticulous",
    wordType: "word",
    meaning: "細部まで注意を払った、きわめて慎重な",
    coreImage: "一つひとつを恐れるほど丁寧に確かめる",
    examples: ["She is meticulous about her notes."],
    source: null,
  },
] as const;

/**
 * 開発用のダミー問題（doc/steps/06-question-engine.md の 7）。
 * プールが空だと開発中に毎回フォールバック生成が走り、Gemini の無料枠を消費する。
 * 形式は lambda/src/lib/questions/formats.ts、形は gemini/schema.ts の検証を通るものにする。
 */
const SEED_QUESTIONS = [
  {
    id: "seed-question-run-into-meaning-to-word",
    vocabularyId: "seed-vocabulary-run-into",
    format: "meaning-to-word",
    prompt: "駅で昔の友人に「偶然出会った」。この「偶然出会う」に当たる表現は？",
    choices: ["run into", "run out", "run over", "run after"],
    answer: "run into",
    explanation: "run into は「進む途中で突き当たる」イメージから「偶然出会う」。",
  },
  {
    id: "seed-question-run-into-word-to-meaning",
    vocabularyId: "seed-vocabulary-run-into",
    format: "word-to-meaning",
    prompt: "We ran into a problem with the server. の ran into の意味は？",
    choices: ["（問題に）ぶつかった", "逃げ出した", "使い切った", "見直した"],
    answer: "（問題に）ぶつかった",
    explanation: "問題などに「突き当たる」ことから「（困難に）ぶつかる」。",
  },
  {
    id: "seed-question-meticulous-fill-in-blank",
    vocabularyId: "seed-vocabulary-meticulous",
    format: "fill-in-blank",
    prompt: "She is ___ about her notes and never misses a detail.",
    choices: ["meticulous", "careless", "generous", "anxious"],
    answer: "meticulous",
    explanation: "「細部まで見落とさない」ので meticulous（きわめて慎重な）。",
  },
] as const;

/** シードの問題の ID。E2E の固定データ（e2e-fixtures.ts）が復習セットに入れる。 */
export const SEED_QUESTION_IDS = SEED_QUESTIONS.map((question) => question.id);

/**
 * シードを投入する。reset-test-db.ts からも呼ぶ（テスト用 DB をリセットした後）。
 * 呼び出し側が db の接続と切断を管理する。
 */
export async function seedDatabase(db: PrismaClient, email: string = SEED_USER_EMAIL): Promise<void> {
  await db.$transaction(async (tx) => {
    const user = await tx.user.upsert({
      where: { email },
      update: {},
      create: { email },
    });

    for (const { id, ...vocabulary } of SEED_VOCABULARIES) {
      const data = { ...vocabulary, examples: [...vocabulary.examples], userId: user.id };
      await tx.vocabulary.upsert({ where: { id }, update: data, create: { id, ...data } });
    }

    for (const { id, ...question } of SEED_QUESTIONS) {
      const data = { ...question, choices: [...question.choices] };
      await tx.question.upsert({ where: { id }, update: data, create: { id, ...data } });
    }
  });

  const count = await db.vocabulary.count({ where: { user: { email } } });
  const questions = await db.question.count({ where: { vocabulary: { user: { email } } } });
  console.log(`seeded: user=${email}, vocabularies=${count}, questions=${questions}`);
}

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not set (lambda/.env を確認してください)");
  }

  const db = createPrismaClient(databaseUrl);
  try {
    await seedDatabase(db);
  } finally {
    await db.$disconnect();
  }
}

// import されたとき（reset-test-db.ts）は実行しない。直接実行されたときだけ流す。
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((cause: unknown) => {
    console.error("seed failed", cause);
    process.exitCode = 1;
  });
}
