import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { HistoryItem } from "@shared/schemas/study";

const api = vi.hoisted(() => ({ listHistory: vi.fn() }));
vi.mock("@/lib/api/history", () => api);

const { default: HistoryPage } = await import("../page");

function item(id: string, overrides: Partial<HistoryItem> = {}): HistoryItem {
  return {
    id,
    questionId: `q-${id}`,
    vocabularyId: "v-1",
    word: "run into",
    prompt: "I ___ an old friend.",
    answer: "ran into",
    correctAnswer: "ran into",
    isCorrect: true,
    answeredAt: "2026-12-20T09:00:00.000Z",
    ...overrides,
  };
}

function listResult(items: HistoryItem[], total = items.length, offset = 0) {
  return { ok: true, data: { items, total, limit: 20, offset } };
}

beforeEach(() => {
  api.listHistory.mockReset();
});

describe("HistoryPage", () => {
  it("shows a loading state, then the attempts", async () => {
    // Arrange
    api.listHistory.mockResolvedValue(
      listResult([item("a-1"), item("a-2", { word: "meticulous", isCorrect: false, answer: "careless", correctAnswer: "meticulous" })]),
    );

    // Act
    render(<HistoryPage />);

    // Assert
    expect(screen.getByRole("status")).toHaveTextContent("読み込み中");
    const correct = await screen.findByRole("listitem", { name: "run into" });
    expect(within(correct).getByText("正解")).toBeInTheDocument();
    expect(within(correct).getByText("I ___ an old friend.")).toBeInTheDocument();
    expect(within(correct).queryByText(/正しい答え/)).not.toBeInTheDocument();

    const incorrect = screen.getByRole("listitem", { name: "meticulous" });
    expect(within(incorrect).getByText("不正解")).toBeInTheDocument();
    expect(within(incorrect).getByText("careless")).toBeInTheDocument();
    expect(within(incorrect).getByText(/正しい答え/)).toHaveTextContent("meticulous");
    expect(within(incorrect).getByRole("time")).toHaveAttribute("dateTime", "2026-12-20T09:00:00.000Z");
  });

  it("requests the first page", async () => {
    api.listHistory.mockResolvedValue(listResult([]));

    render(<HistoryPage />);

    await screen.findByText(/まだ解答履歴がありません/);
    expect(api.listHistory).toHaveBeenCalledWith({ limit: 20, offset: 0 }, expect.any(AbortSignal));
  });

  it("moves to the next page", async () => {
    api.listHistory
      .mockResolvedValueOnce(listResult([item("a-1")], 21))
      .mockResolvedValueOnce(listResult([item("a-21", { word: "meticulous" })], 21, 20));
    const user = userEvent.setup();
    render(<HistoryPage />);

    await user.click(await screen.findByRole("button", { name: "次へ" }));

    expect(await screen.findByRole("listitem", { name: "meticulous" })).toBeInTheDocument();
    expect(api.listHistory).toHaveBeenLastCalledWith({ limit: 20, offset: 20 }, expect.any(AbortSignal));
  });

  it("shows the error and retries", async () => {
    api.listHistory
      .mockResolvedValueOnce({ ok: false, error: { message: "通信に失敗しました。" } })
      .mockResolvedValueOnce(listResult([item("a-1")]));
    const user = userEvent.setup();
    render(<HistoryPage />);

    await user.click(await screen.findByRole("button", { name: "もう一度読み込む" }));

    expect(await screen.findByRole("listitem", { name: "run into" })).toBeInTheDocument();
  });
});
