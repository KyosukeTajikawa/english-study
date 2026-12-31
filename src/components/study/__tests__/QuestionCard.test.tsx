import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { QuestionForClient } from "@shared/schemas/study";
import type { AnswerState } from "@/lib/hooks/useAnswerSubmission";
import { QuestionCard } from "../QuestionCard";

const QUESTION: QuestionForClient = {
  id: "q-1",
  format: "fill-in-blank",
  prompt: "I ___ an old friend.",
  choices: ["ran into", "ran out", "ran over", "ran off"],
};

const RESULT = { isCorrect: false, correctAnswer: "ran into", explanation: "解説", isAlreadyAnswered: false };

function setup(state: AnswerState = { status: "unanswered" }, question = QUESTION) {
  const onSelect = vi.fn();
  const user = userEvent.setup();
  const view = render(<QuestionCard question={question} state={state} onSelect={onSelect} />);
  return { onSelect, user, view };
}

function choiceButtons() {
  return within(screen.getByRole("group", { name: "選択肢" })).getAllByRole("button");
}

describe("QuestionCard", () => {
  it("shows the prompt, the instruction for the format and every choice", () => {
    // Act
    setup();

    // Assert
    expect(screen.getByText("I ___ an old friend.")).toBeInTheDocument();
    expect(screen.getByText("空欄に入る語句を選んでください。")).toBeInTheDocument();
    expect(choiceButtons().map((button) => button.textContent).sort()).toEqual([...QUESTION.choices].sort());
  });

  it("sends the chosen value when a choice is clicked", async () => {
    const { onSelect, user } = setup();

    await user.click(screen.getByRole("button", { name: "ran over" }));

    expect(onSelect).toHaveBeenCalledWith("ran over");
  });

  it("disables every choice while submitting (no double submission)", async () => {
    const { onSelect, user } = setup({ status: "submitting", choice: "ran over" });

    for (const button of choiceButtons()) {
      expect(button).toBeDisabled();
    }
    await user.click(screen.getByRole("button", { name: /ran over/ }));
    expect(onSelect).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /ran over/ })).toHaveTextContent("送信中");
  });

  it("marks the correct answer and the user's wrong choice after answering", () => {
    setup({ status: "answered", choice: "ran out", result: RESULT });

    for (const button of choiceButtons()) {
      expect(button).toBeDisabled();
    }
    expect(screen.getByRole("button", { name: /ran into/ })).toHaveTextContent("正解");
    expect(screen.getByRole("button", { name: /ran out/ })).toHaveTextContent("あなたの解答");
  });

  it("keeps the choices enabled after a failure so the user can try again", () => {
    setup({ status: "failed", choice: "ran out", message: "失敗" });

    for (const button of choiceButtons()) {
      expect(button).toBeEnabled();
    }
  });

  it("renders Gemini text as plain text, never as HTML", () => {
    const question = { ...QUESTION, prompt: "<img src=x onerror=alert(1)> ___", choices: ["<b>a</b>", "b", "c", "d"] };

    const { view } = setup({ status: "unanswered" }, question);

    expect(view.container.querySelector("img")).toBeNull();
    expect(view.container.querySelector("b")).toBeNull();
    expect(screen.getByText("<img src=x onerror=alert(1)> ___")).toBeInTheDocument();
  });

  it("keeps the shuffled order across re-renders of the same question", () => {
    const { view } = setup();
    const before = choiceButtons().map((button) => button.textContent);

    view.rerender(<QuestionCard question={QUESTION} state={{ status: "submitting", choice: "ran out" }} onSelect={vi.fn()} />);

    const after = choiceButtons().map((button) => button.textContent?.replace(/送信中…$/, ""));
    expect(after).toEqual(before);
  });

  it("shows the choices of a new question when the question changes", () => {
    const { view } = setup();
    const next = { ...QUESTION, id: "q-2", choices: ["w", "x", "y", "z"] };

    view.rerender(<QuestionCard question={next} state={{ status: "unanswered" }} onSelect={vi.fn()} />);

    expect(choiceButtons().map((button) => button.textContent).sort()).toEqual(["w", "x", "y", "z"]);
  });
});
