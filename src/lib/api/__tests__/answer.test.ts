import { beforeEach, describe, expect, it, vi } from "vitest";
import { answerResultSchema, historyListSchema } from "@shared/schemas/study";

const apiRequest = vi.hoisted(() => vi.fn());
vi.mock("../../api-client", () => ({ apiRequest }));

const { submitAnswer } = await import("../answer");
const { listHistory } = await import("../history");

beforeEach(() => {
  apiRequest.mockReset();
  apiRequest.mockResolvedValue({ ok: true, data: null });
});

describe("submitAnswer", () => {
  it("posts the chosen value (not an index) with the daily set", async () => {
    // Arrange
    const input = { questionId: "q-1", dailySetId: "set-1", answer: "run into" };

    // Act
    await submitAnswer(input);

    // Assert
    expect(apiRequest).toHaveBeenCalledWith("/answer", answerResultSchema, { method: "POST", body: input });
  });
});

describe("listHistory", () => {
  it("lists with limit and offset in the query", async () => {
    const signal = new AbortController().signal;

    await listHistory({ limit: 20, offset: 40 }, signal);

    expect(apiRequest).toHaveBeenCalledWith("/history?limit=20&offset=40", historyListSchema, { signal });
  });
});
