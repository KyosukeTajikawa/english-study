import { expect, test, type APIRequestContext } from "@playwright/test";

/**
 * 単語帳の E2E。本番と同じ中継経路（Pages Functions → local-server）で
 * 登録・編集・削除・一覧を通す。テスト用 DB は test:e2e の前にリセット済み。
 *
 * 各テストは最初に単語を全件（論理）削除して、互いの結果に依存しないようにする。
 */

const LIST_LIMIT = 100;

async function deleteAllVocabularies(request: APIRequestContext): Promise<void> {
  const response = await request.get(`/api/vocabulary?limit=${LIST_LIMIT}`);
  expect(response.ok()).toBe(true);
  const { data } = (await response.json()) as { data: { items: { id: string }[] } };
  for (const { id } of data.items) {
    const deleted = await request.delete(`/api/vocabulary/${encodeURIComponent(id)}`);
    expect(deleted.ok()).toBe(true);
  }
}

async function createVocabulary(request: APIRequestContext, word: string, meaning: string): Promise<void> {
  const response = await request.post("/api/vocabulary", {
    data: { word, wordType: "word", meaning, examples: [] },
  });
  expect(response.status()).toBe(201);
}

test.beforeEach(async ({ request }) => {
  await deleteAllVocabularies(request);
});

test("shows a guide to registration when there are no vocabularies", async ({ page }) => {
  // Act
  await page.goto("/vocabulary");

  // Assert
  await expect(page.getByText("まだ単語がありません")).toBeVisible();
  await page.getByRole("link", { name: "最初の単語を登録する" }).click();
  await expect(page).toHaveURL(/\/vocabulary\/new$/);
});

test("a registered vocabulary appears in the list", async ({ page }) => {
  await page.goto("/vocabulary/new");

  await page.getByLabel("単語・イディオム（必須）").fill("serendipity");
  await page.getByRole("radio", { name: "イディオム" }).check();
  await page.getByLabel("意味（必須）").fill("思いがけない幸運な発見");
  await page.getByRole("button", { name: "例文を追加" }).click();
  await page.getByLabel("例文 1", { exact: true }).fill("It was pure serendipity.");
  await page.getByRole("button", { name: "登録する" }).click();

  await expect(page).toHaveURL(/\/vocabulary$/);
  const item = page.getByRole("listitem", { name: "serendipity" });
  await expect(item).toContainText("思いがけない幸運な発見");
  await expect(item).toContainText("It was pure serendipity.");
});

test("shows field errors for an invalid input", async ({ page }) => {
  await page.goto("/vocabulary/new");

  await page.getByRole("button", { name: "登録する" }).click();

  await expect(page.getByText("単語・イディオムを入力してください。")).toBeVisible();
  await expect(page.getByText("意味を入力してください。")).toBeVisible();
});

test("an edit is reflected in the list", async ({ page, request }) => {
  await createVocabulary(request, "meticulous", "慎重な");
  await page.goto("/vocabulary");

  await page.getByRole("listitem", { name: "meticulous" }).getByRole("link", { name: "編集" }).click();
  const meaning = page.getByLabel("意味（必須）");
  await expect(meaning).toHaveValue("慎重な");
  await meaning.fill("きわめて慎重な");
  await page.getByRole("button", { name: "保存する" }).click();

  await expect(page).toHaveURL(/\/vocabulary$/);
  await expect(page.getByRole("listitem", { name: "meticulous" })).toContainText("きわめて慎重な");
});

test("a deleted vocabulary disappears from the list", async ({ page, request }) => {
  await createVocabulary(request, "ephemeral", "はかない");
  await page.goto("/vocabulary");
  page.once("dialog", (dialog) => dialog.accept());

  await page.getByRole("listitem", { name: "ephemeral" }).getByRole("button", { name: "削除" }).click();

  await expect(page.getByRole("listitem", { name: "ephemeral" })).toHaveCount(0);
  await expect(page.getByText("まだ単語がありません")).toBeVisible();
});
