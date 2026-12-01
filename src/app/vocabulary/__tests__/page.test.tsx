import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  listVocabularies: vi.fn(),
  deleteVocabulary: vi.fn(),
}));
vi.mock("@/lib/api/vocabulary", () => api);

const { default: VocabularyPage } = await import("../page");

function vocabulary(id: string, word: string) {
  return {
    id,
    word,
    wordType: "word" as const,
    meaning: `${word} の意味`,
    coreImage: "コア",
    examples: ["An example."],
    source: "本",
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z",
  };
}

function listResult(items: ReturnType<typeof vocabulary>[], total = items.length, offset = 0) {
  return { ok: true, data: { items, total, limit: 20, offset } };
}

beforeEach(() => {
  api.listVocabularies.mockReset();
  api.deleteVocabulary.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("VocabularyPage", () => {
  it("shows a loading state, then the list", async () => {
    // Arrange
    api.listVocabularies.mockResolvedValue(listResult([vocabulary("v1", "meticulous")]));

    // Act
    render(<VocabularyPage />);

    // Assert
    expect(screen.getByRole("status")).toHaveTextContent("読み込み中");
    const item = await screen.findByRole("listitem", { name: "meticulous" });
    expect(within(item).getByText("meticulous の意味")).toBeInTheDocument();
    expect(within(item).getByRole("link", { name: "編集" })).toHaveAttribute("href", "/vocabulary/edit?id=v1");
  });

  it("guides the user to register when there are no vocabularies", async () => {
    api.listVocabularies.mockResolvedValue(listResult([]));

    render(<VocabularyPage />);

    expect(await screen.findByText(/まだ単語がありません/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "最初の単語を登録する" })).toHaveAttribute("href", "/vocabulary/new");
  });

  it("shows the error and retries", async () => {
    api.listVocabularies
      .mockResolvedValueOnce({ ok: false, error: { message: "通信に失敗しました。" } })
      .mockResolvedValueOnce(listResult([vocabulary("v1", "meticulous")]));
    const user = userEvent.setup();
    render(<VocabularyPage />);

    await user.click(await screen.findByRole("button", { name: "もう一度読み込む" }));

    expect(await screen.findByRole("listitem", { name: "meticulous" })).toBeInTheDocument();
  });

  it("deletes after confirmation and reloads the list", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    api.listVocabularies
      .mockResolvedValueOnce(listResult([vocabulary("v1", "meticulous"), vocabulary("v2", "run into")]))
      .mockResolvedValueOnce(listResult([vocabulary("v2", "run into")]));
    api.deleteVocabulary.mockResolvedValue({ ok: true, data: { id: "v1" } });
    const user = userEvent.setup();
    render(<VocabularyPage />);

    const item = await screen.findByRole("listitem", { name: "meticulous" });
    await user.click(within(item).getByRole("button", { name: "削除" }));

    expect(api.deleteVocabulary).toHaveBeenCalledWith("v1");
    expect(await screen.findByRole("listitem", { name: "run into" })).toBeInTheDocument();
    expect(screen.queryByRole("listitem", { name: "meticulous" })).not.toBeInTheDocument();
  });

  it("does nothing when the deletion is cancelled", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(false);
    api.listVocabularies.mockResolvedValue(listResult([vocabulary("v1", "meticulous")]));
    const user = userEvent.setup();
    render(<VocabularyPage />);

    await user.click(await screen.findByRole("button", { name: "削除" }));

    expect(api.deleteVocabulary).not.toHaveBeenCalled();
  });

  it("shows an error when the deletion fails", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    api.listVocabularies.mockResolvedValue(listResult([vocabulary("v1", "meticulous")]));
    api.deleteVocabulary.mockResolvedValue({ ok: false, error: { message: "単語が見つかりません。" } });
    const user = userEvent.setup();
    render(<VocabularyPage />);

    await user.click(await screen.findByRole("button", { name: "削除" }));

    expect(await screen.findByText("単語が見つかりません。")).toBeInTheDocument();
  });

  it("pages through the list and steps back after deleting the last item on a page", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const firstPage = Array.from({ length: 20 }, (_, index) => vocabulary(`v${index}`, `word${index}`));
    let isDeleted = false;
    api.listVocabularies.mockImplementation(async ({ offset }: { offset: number }) => {
      if (offset === 0) return listResult(firstPage, isDeleted ? 20 : 21, 0);
      return isDeleted ? listResult([], 20, 20) : listResult([vocabulary("v20", "word20")], 21, 20);
    });
    api.deleteVocabulary.mockImplementation(async () => {
      isDeleted = true;
      return { ok: true, data: { id: "v20" } };
    });
    const user = userEvent.setup();
    render(<VocabularyPage />);

    await user.click(await screen.findByRole("button", { name: "次へ" }));
    expect(await screen.findByText("21〜21 件 / 全 21 件")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "削除" }));

    expect(await screen.findByRole("listitem", { name: "word0" })).toBeInTheDocument();
    expect(api.listVocabularies).toHaveBeenLastCalledWith({ limit: 20, offset: 0 }, expect.anything());
  });

  it("goes back to the previous page", async () => {
    const firstPage = Array.from({ length: 20 }, (_, index) => vocabulary(`v${index}`, `word${index}`));
    api.listVocabularies.mockImplementation(async ({ offset }: { offset: number }) =>
      offset === 0 ? listResult(firstPage, 21, 0) : listResult([vocabulary("v20", "word20")], 21, 20),
    );
    const user = userEvent.setup();
    render(<VocabularyPage />);

    await user.click(await screen.findByRole("button", { name: "次へ" }));
    await user.click(await screen.findByRole("button", { name: "前へ" }));

    expect(await screen.findByText("1〜20 件 / 全 21 件")).toBeInTheDocument();
  });
});
