import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { VocabularyForm } from "../VocabularyForm";

const EXISTING = {
  id: "v1",
  word: "run into",
  wordType: "idiom" as const,
  meaning: "偶然出会う",
  coreImage: null,
  examples: ["I ran into him.", "We ran into trouble."],
  source: "映画",
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
};

function setup(onSubmit = vi.fn().mockResolvedValue({ ok: true, data: null }), initialValue?: typeof EXISTING) {
  const user = userEvent.setup();
  render(<VocabularyForm submitLabel="登録する" onSubmit={onSubmit} initialValue={initialValue} />);
  return { user, onSubmit };
}

describe("VocabularyForm", () => {
  it("submits the normalized input and drops blank example rows", async () => {
    // Arrange
    const { user, onSubmit } = setup();

    // Act
    await user.type(screen.getByLabelText("単語・イディオム（必須）"), "  meticulous ");
    await user.type(screen.getByLabelText("意味（必須）"), "きわめて慎重な");
    await user.click(screen.getByRole("button", { name: "例文を追加" }));
    await user.type(screen.getByLabelText("例文 1"), "She is meticulous.");
    await user.click(screen.getByRole("button", { name: "例文を追加" }));
    await user.click(screen.getByRole("button", { name: "登録する" }));

    // Assert
    expect(onSubmit).toHaveBeenCalledWith({
      word: "meticulous",
      wordType: "word",
      meaning: "きわめて慎重な",
      coreImage: null,
      examples: ["She is meticulous."],
      source: null,
    });
  });

  it("shows field errors without calling the API when required fields are empty", async () => {
    const { user, onSubmit } = setup();

    await user.click(screen.getByRole("button", { name: "登録する" }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText("単語・イディオムを入力してください。")).toBeInTheDocument();
    expect(screen.getByText("意味を入力してください。")).toBeInTheDocument();
    expect(screen.getByLabelText("単語・イディオム（必須）")).toHaveAttribute("aria-invalid", "true");
  });

  it("shows the server's field errors", async () => {
    const onSubmit = vi.fn().mockResolvedValue({
      ok: false,
      error: { message: "入力内容に誤りがあります。", fields: { word: ["既に登録されています。"] } },
    });
    const { user } = setup(onSubmit, EXISTING);

    await user.click(screen.getByRole("button", { name: "登録する" }));

    expect(await screen.findByText("既に登録されています。")).toBeInTheDocument();
    expect(screen.getByText("入力内容に誤りがあります。")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "登録する" })).toBeEnabled();
  });

  it("disables the submit button while submitting to prevent double submission", async () => {
    let finish: (value: unknown) => void = () => {};
    const onSubmit = vi.fn(() => new Promise((resolve) => (finish = resolve)));
    const { user } = setup(onSubmit as never, EXISTING);

    await user.click(screen.getByRole("button", { name: "登録する" }));
    await user.click(screen.getByRole("button", { name: "送信中…" }));

    expect(screen.getByRole("button", { name: "送信中…" })).toBeDisabled();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    finish({ ok: true, data: null });
  });

  it("fills in the existing values and lets the user choose the word type", async () => {
    const { user, onSubmit } = setup(undefined, EXISTING);

    expect(screen.getByLabelText("単語・イディオム（必須）")).toHaveValue("run into");
    expect(screen.getByLabelText("出典（任意・どこで見聞きしたか）")).toHaveValue("映画");
    await user.click(screen.getByLabelText("単語"));
    await user.click(screen.getByRole("button", { name: "例文 1 を削除" }));
    await user.clear(screen.getByLabelText("コアイメージ（任意）"));
    await user.type(screen.getByLabelText("コアイメージ（任意）"), "ぶつかる");
    await user.click(screen.getByRole("button", { name: "登録する" }));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ wordType: "word", coreImage: "ぶつかる", examples: ["We ran into trouble."] }),
      ),
    );
  });

  it("does not allow more than five examples", async () => {
    const { user } = setup();
    const addButton = screen.getByRole("button", { name: "例文を追加" });

    for (let count = 0; count < 5; count += 1) {
      await user.click(addButton);
    }

    expect(addButton).toBeDisabled();
    expect(screen.getAllByRole("textbox", { name: /^例文 \d$/ })).toHaveLength(5);
  });

  it("edits an example in place", async () => {
    const { user, onSubmit } = setup(undefined, EXISTING);

    await user.type(screen.getByLabelText("例文 2"), "!");
    await user.click(screen.getByRole("button", { name: "登録する" }));

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ examples: ["I ran into him.", "We ran into trouble.!"] }),
    );
  });
});
