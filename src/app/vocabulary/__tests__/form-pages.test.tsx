import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** 新規登録（/vocabulary/new）と編集（/vocabulary/edit?id=）の画面。 */

const api = vi.hoisted(() => ({
  createVocabulary: vi.fn(),
  getVocabulary: vi.fn(),
  updateVocabulary: vi.fn(),
}));
vi.mock("@/lib/api/vocabulary", () => api);

const navigation = vi.hoisted(() => ({ push: vi.fn(), searchParams: new URLSearchParams() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: navigation.push }),
  useSearchParams: () => navigation.searchParams,
}));

const { default: NewVocabularyPage } = await import("../new/page");
const { default: EditVocabularyPage } = await import("../edit/page");

const EXISTING = {
  id: "v1",
  word: "run into",
  wordType: "idiom" as const,
  meaning: "偶然出会う",
  coreImage: null,
  examples: [],
  source: null,
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
};

beforeEach(() => {
  vi.resetAllMocks();
  navigation.searchParams = new URLSearchParams();
});

describe("NewVocabularyPage", () => {
  it("creates the vocabulary and returns to the list", async () => {
    // Arrange
    api.createVocabulary.mockResolvedValue({ ok: true, data: EXISTING });
    const user = userEvent.setup();
    render(<NewVocabularyPage />);

    // Act
    await user.type(screen.getByLabelText("単語・イディオム（必須）"), "run into");
    await user.type(screen.getByLabelText("意味（必須）"), "偶然出会う");
    await user.click(screen.getByRole("button", { name: "登録する" }));

    // Assert
    expect(api.createVocabulary).toHaveBeenCalledWith(expect.objectContaining({ word: "run into" }));
    expect(navigation.push).toHaveBeenCalledWith("/vocabulary");
  });

  it("stays on the page when the API rejects the input", async () => {
    api.createVocabulary.mockResolvedValue({ ok: false, error: { message: "入力内容に誤りがあります。" } });
    const user = userEvent.setup();
    render(<NewVocabularyPage />);

    await user.type(screen.getByLabelText("単語・イディオム（必須）"), "x");
    await user.type(screen.getByLabelText("意味（必須）"), "y");
    await user.click(screen.getByRole("button", { name: "登録する" }));

    expect(await screen.findByText("入力内容に誤りがあります。")).toBeInTheDocument();
    expect(navigation.push).not.toHaveBeenCalled();
  });
});

describe("EditVocabularyPage", () => {
  it("loads the vocabulary from ?id= and saves the changes", async () => {
    navigation.searchParams = new URLSearchParams({ id: "v1" });
    api.getVocabulary.mockResolvedValue({ ok: true, data: EXISTING });
    api.updateVocabulary.mockResolvedValue({ ok: true, data: EXISTING });
    const user = userEvent.setup();
    render(<EditVocabularyPage />);

    const meaning = await screen.findByLabelText("意味（必須）");
    await user.clear(meaning);
    await user.type(meaning, "ばったり会う");
    await user.click(screen.getByRole("button", { name: "保存する" }));

    expect(api.getVocabulary).toHaveBeenCalledWith("v1", expect.anything());
    expect(api.updateVocabulary).toHaveBeenCalledWith("v1", expect.objectContaining({ meaning: "ばったり会う" }));
    expect(navigation.push).toHaveBeenCalledWith("/vocabulary");
  });

  it("shows an error when the vocabulary is not found", async () => {
    navigation.searchParams = new URLSearchParams({ id: "missing" });
    api.getVocabulary.mockResolvedValue({ ok: false, error: { message: "単語が見つかりません。" } });

    render(<EditVocabularyPage />);

    expect(await screen.findByText("単語が見つかりません。")).toBeInTheDocument();
  });

  it("explains that no id was given", () => {
    render(<EditVocabularyPage />);

    expect(screen.getByText("編集する単語が指定されていません。")).toBeInTheDocument();
    expect(api.getVocabulary).not.toHaveBeenCalled();
  });
});
