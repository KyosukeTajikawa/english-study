import { expect, test, type APIRequestContext } from "@playwright/test";

/**
 * 学習履歴の E2E。本番と同じ中継経路（Pages Functions → local-server）で
 * 解答 API → 履歴画面を通す。出題画面はステップ8で作るので、解答は API で直接送る。
 *
 * 復習セットとシードの問題は test:e2e の前のリセットで用意される
 * （lambda/prisma/e2e-fixtures.ts、lambda/prisma/seed.ts）。ID はそちらと揃えること。
 */

const DAILY_SET_ID = "e2e-daily-set";
const RUN_INTO_QUESTION_ID = "seed-question-run-into-meaning-to-word";
const METICULOUS_QUESTION_ID = "seed-question-meticulous-fill-in-blank";

const HTTP_CREATED = 201;
const HTTP_CONFLICT = 409;

async function answer(request: APIRequestContext, questionId: string, choice: string) {
  const response = await request.post("/api/answer", {
    data: { questionId, dailySetId: DAILY_SET_ID, answer: choice },
  });
  return { status: response.status(), body: await response.json() };
}

test("an answer is recorded once and shown in the history", async ({ page, request }) => {
  // Arrange: 1回目は記録される（再実行時は既に記録済みで 409）
  const first = await answer(request, RUN_INTO_QUESTION_ID, "run into");
  expect([HTTP_CREATED, HTTP_CONFLICT]).toContain(first.status);
  expect(first.body.data).toMatchObject({ isCorrect: true, correctAnswer: "run into" });
  expect(first.body.data).toHaveProperty("explanation");

  // 同じセットの同じ問題への再解答は 409。最初の結果が返り、Attempt は増えない
  const second = await answer(request, RUN_INTO_QUESTION_ID, "run out");
  expect(second.status).toBe(HTTP_CONFLICT);
  expect(second.body.data).toMatchObject({ isCorrect: true, isAlreadyAnswered: true });

  const wrong = await answer(request, METICULOUS_QUESTION_ID, "careless");
  expect([HTTP_CREATED, HTTP_CONFLICT]).toContain(wrong.status);

  // Act: ナビゲーションから履歴画面へ
  await page.goto("/");
  await page.getByRole("navigation", { name: "メイン" }).getByRole("link", { name: "履歴" }).click();

  // Assert
  await expect(page).toHaveURL(/\/history$/);
  const correct = page.getByRole("listitem", { name: "run into" });
  await expect(correct).toHaveCount(1);
  await expect(correct).toContainText("正解");

  const incorrect = page.getByRole("listitem", { name: "meticulous" });
  await expect(incorrect).toContainText("不正解");
  await expect(incorrect).toContainText("careless");
  await expect(incorrect).toContainText("正しい答え: meticulous");
});

test("a question that does not exist cannot be answered (404)", async ({ request }) => {
  const result = await answer(request, "not-in-the-set", "anything");

  expect(result.status).toBe(404);
});
