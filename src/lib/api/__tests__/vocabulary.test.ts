import { beforeEach, describe, expect, it, vi } from "vitest";
import type { VocabularyFormInput } from "@shared/schemas/vocabulary";

const apiRequest = vi.hoisted(() => vi.fn());
vi.mock("../../api-client", () => ({ apiRequest }));

const api = await import("../vocabulary");

const INPUT: VocabularyFormInput = { word: "run into", wordType: "idiom", meaning: "偶然出会う", examples: [] };

beforeEach(() => {
  apiRequest.mockReset();
  apiRequest.mockResolvedValue({ ok: true, data: null });
});

describe("vocabulary API", () => {
  it("lists with limit and offset in the query", async () => {
    // Act
    await api.listVocabularies({ limit: 20, offset: 40 });

    // Assert
    expect(apiRequest).toHaveBeenCalledWith("/vocabulary?limit=20&offset=40", expect.anything(), {
      signal: undefined,
    });
  });

  it("encodes the id in the path", async () => {
    await api.getVocabulary("a/b c");

    expect(apiRequest).toHaveBeenCalledWith("/vocabulary/a%2Fb%20c", expect.anything(), { signal: undefined });
  });

  it("creates with POST", async () => {
    await api.createVocabulary(INPUT);

    expect(apiRequest).toHaveBeenCalledWith("/vocabulary", expect.anything(), { method: "POST", body: INPUT });
  });

  it("updates with PUT", async () => {
    await api.updateVocabulary("v1", INPUT);

    expect(apiRequest).toHaveBeenCalledWith("/vocabulary/v1", expect.anything(), { method: "PUT", body: INPUT });
  });

  it("deletes with DELETE", async () => {
    await api.deleteVocabulary("v1");

    expect(apiRequest).toHaveBeenCalledWith("/vocabulary/v1", expect.anything(), { method: "DELETE" });
  });
});
