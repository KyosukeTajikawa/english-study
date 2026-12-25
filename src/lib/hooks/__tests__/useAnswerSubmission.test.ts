import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ submitAnswer: vi.fn() }));
vi.mock("@/lib/api/answer", () => api);

const { useAnswerSubmission } = await import("../useAnswerSubmission");

const TARGET = { questionId: "q-1", dailySetId: "set-1" };
const RESULT = { isCorrect: true, correctAnswer: "run into", explanation: "解説", isAlreadyAnswered: false };

/** 解決を外から制御できる Promise。送信中の状態を観察するために使う。 */
function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

beforeEach(() => {
  api.submitAnswer.mockReset();
});

describe("useAnswerSubmission", () => {
  it("starts unanswered", () => {
    const { result } = renderHook(() => useAnswerSubmission(TARGET));

    expect(result.current.state).toEqual({ status: "unanswered" });
  });

  it("goes through submitting to answered", async () => {
    // Arrange
    const pending = deferred<unknown>();
    api.submitAnswer.mockReturnValue(pending.promise);
    const { result } = renderHook(() => useAnswerSubmission(TARGET));

    // Act
    act(() => result.current.submit("run into"));

    // Assert
    expect(result.current.state).toEqual({ status: "submitting", choice: "run into" });
    expect(api.submitAnswer).toHaveBeenCalledWith({ ...TARGET, answer: "run into" });

    await act(async () => pending.resolve({ ok: true, data: RESULT }));
    expect(result.current.state).toEqual({ status: "answered", choice: "run into", result: RESULT });
  });

  it("ignores a second submit while the first is in flight (double submission)", async () => {
    const pending = deferred<unknown>();
    api.submitAnswer.mockReturnValue(pending.promise);
    const { result } = renderHook(() => useAnswerSubmission(TARGET));

    act(() => {
      result.current.submit("run into");
      result.current.submit("run out");
    });

    expect(api.submitAnswer).toHaveBeenCalledTimes(1);
    await act(async () => pending.resolve({ ok: true, data: RESULT }));
  });

  it("ignores submits after it is answered", async () => {
    api.submitAnswer.mockResolvedValue({ ok: true, data: RESULT });
    const { result } = renderHook(() => useAnswerSubmission(TARGET));
    await act(async () => result.current.submit("run into"));

    act(() => result.current.submit("run out"));

    expect(api.submitAnswer).toHaveBeenCalledTimes(1);
    expect(result.current.state.status).toBe("answered");
  });

  it("keeps the error and retries with the same choice", async () => {
    api.submitAnswer
      .mockResolvedValueOnce({ ok: false, error: { message: "通信に失敗しました。" } })
      .mockResolvedValueOnce({ ok: true, data: RESULT });
    const { result } = renderHook(() => useAnswerSubmission(TARGET));

    await act(async () => result.current.submit("run into"));
    expect(result.current.state).toEqual({ status: "failed", choice: "run into", message: "通信に失敗しました。" });

    await act(async () => result.current.retry());
    expect(api.submitAnswer).toHaveBeenLastCalledWith({ ...TARGET, answer: "run into" });
    expect(result.current.state.status).toBe("answered");
  });

  it("lets the user pick another choice after a failure", async () => {
    api.submitAnswer
      .mockResolvedValueOnce({ ok: false, error: { message: "失敗" } })
      .mockResolvedValueOnce({ ok: true, data: RESULT });
    const { result } = renderHook(() => useAnswerSubmission(TARGET));
    await act(async () => result.current.submit("run out"));

    await act(async () => result.current.submit("run into"));

    expect(api.submitAnswer).toHaveBeenLastCalledWith({ ...TARGET, answer: "run into" });
  });

  it("does nothing on retry when there is no failure", () => {
    const { result } = renderHook(() => useAnswerSubmission(TARGET));

    act(() => result.current.retry());

    expect(api.submitAnswer).not.toHaveBeenCalled();
  });

  it("turns an unexpected exception into a failure instead of swallowing it", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    api.submitAnswer.mockRejectedValue(new Error("boom"));
    const { result } = renderHook(() => useAnswerSubmission(TARGET));

    act(() => result.current.submit("run into"));

    await waitFor(() => expect(result.current.state.status).toBe("failed"));
    expect(console.error).toHaveBeenCalled();
  });
});
