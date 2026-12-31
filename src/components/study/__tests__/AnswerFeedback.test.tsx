import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AnswerFeedback } from "../AnswerFeedback";

const RESULT = {
  isCorrect: true,
  correctAnswer: "run into",
  explanation: "run into は「偶然出会う」。",
  isAlreadyAnswered: false,
};

describe("AnswerFeedback", () => {
  it.each([
    [{ status: "unanswered" as const }],
    [{ status: "submitting" as const, choice: "run into" }],
  ])("renders nothing before the result (%o)", (state) => {
    const { container } = render(<AnswerFeedback state={state} onRetry={vi.fn()} />);

    expect(container).toBeEmptyDOMElement();
  });

  it("shows a correct result with the explanation", () => {
    // Act
    render(<AnswerFeedback state={{ status: "answered", choice: "run into", result: RESULT }} onRetry={vi.fn()} />);

    // Assert
    expect(screen.getByRole("heading", { name: "正解！" })).toBeInTheDocument();
    expect(screen.getByText(RESULT.explanation)).toBeInTheDocument();
    expect(screen.queryByText(/解答済み/)).not.toBeInTheDocument();
  });

  it("shows an incorrect result with the correct answer", () => {
    const result = { ...RESULT, isCorrect: false };

    render(<AnswerFeedback state={{ status: "answered", choice: "run out", result }} onRetry={vi.fn()} />);

    expect(screen.getByRole("heading", { name: "不正解" })).toBeInTheDocument();
    expect(screen.getByText("run into")).toBeInTheDocument();
  });

  it("tells the user the question was already answered (409)", () => {
    const result = { ...RESULT, isAlreadyAnswered: true };

    render(<AnswerFeedback state={{ status: "answered", choice: "run into", result }} onRetry={vi.fn()} />);

    expect(screen.getByText(/解答済み/)).toBeInTheDocument();
  });

  it("shows the error with a retry button instead of swallowing it", async () => {
    const onRetry = vi.fn();
    const user = userEvent.setup();
    render(
      <AnswerFeedback state={{ status: "failed", choice: "run into", message: "通信に失敗しました。" }} onRetry={onRetry} />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("通信に失敗しました。");
    await user.click(screen.getByRole("button", { name: "もう一度送信する" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("renders the explanation as plain text, never as HTML", () => {
    const result = { ...RESULT, explanation: "<script>alert(1)</script>" };

    const { container } = render(
      <AnswerFeedback state={{ status: "answered", choice: "run into", result }} onRetry={vi.fn()} />,
    );

    expect(container.querySelector("script")).toBeNull();
    expect(screen.getByText("<script>alert(1)</script>")).toBeInTheDocument();
  });
});
