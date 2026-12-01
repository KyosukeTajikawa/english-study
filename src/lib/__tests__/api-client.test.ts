import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { apiRequest, sessionRecovery } from "../api-client";

const dataSchema = z.object({ id: z.string() });

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

/** Access のログインページ（HTML）。セッション切れのときに返ってくる。 */
function htmlResponse(): Response {
  return new Response("<html>Sign in</html>", { status: 200, headers: { "content-type": "text/html" } });
}

/** redirect: "manual" で 302 を受けたときの fetch の戻り値。 */
function opaqueRedirect(): Response {
  const response = new Response(null, { status: 200 });
  Object.defineProperty(response, "type", { value: "opaqueredirect" });
  return response;
}

const fetchMock = vi.fn<typeof fetch>();
let reload: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  reload = vi.spyOn(sessionRecovery, "reload").mockImplementation(() => {});
  window.sessionStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  fetchMock.mockReset();
});

describe("apiRequest: success", () => {
  it("calls the relative /api path and returns the validated data", async () => {
    // Arrange
    fetchMock.mockResolvedValue(jsonResponse({ ok: true, data: { id: "v1", extra: "dropped" } }));

    // Act
    const result = await apiRequest("/vocabulary/v1", dataSchema);

    // Assert
    expect(result).toEqual({ ok: true, data: { id: "v1" } });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("/api/vocabulary/v1");
    expect(init).toMatchObject({ method: "GET", redirect: "manual" });
  });

  it("sends a JSON body", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ ok: true, data: { id: "v1" } }, 201));

    await apiRequest("/vocabulary", dataSchema, { method: "POST", body: { word: "x" } });

    const init = fetchMock.mock.calls[0]?.[1];
    expect(init?.body).toBe(JSON.stringify({ word: "x" }));
    expect(new Headers(init?.headers).get("content-type")).toBe("application/json");
  });
});

describe("apiRequest: failures are results, not exceptions", () => {
  it("returns the server's error with field errors", async () => {
    const error = { message: "入力内容に誤りがあります。", fields: { word: ["必須です。"] } };
    fetchMock.mockResolvedValue(jsonResponse({ ok: false, error }, 400));

    const result = await apiRequest("/vocabulary", dataSchema, { method: "POST", body: {} });

    expect(result).toEqual({ ok: false, error });
  });

  it("returns a network error as a result", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));

    const result = await apiRequest("/vocabulary", dataSchema);

    expect(result).toMatchObject({ ok: false, error: { message: expect.stringContaining("通信") } });
  });

  it("rejects a success payload that does not match the schema", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ ok: true, data: { id: 1 } }));

    const result = await apiRequest("/vocabulary/v1", dataSchema);

    expect(result.ok).toBe(false);
  });

  it("rejects a JSON body that is not an API envelope", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ unexpected: true }, 502));

    const result = await apiRequest("/vocabulary/v1", dataSchema);

    expect(result.ok).toBe(false);
  });

  it("handles a broken JSON body", async () => {
    fetchMock.mockResolvedValue(
      new Response("{broken", { status: 200, headers: { "content-type": "application/json" } }),
    );

    const result = await apiRequest("/vocabulary/v1", dataSchema);

    expect(result.ok).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});

describe("apiRequest: Access session expiry", () => {
  it("does not reload on an HTML gateway error page", async () => {
    fetchMock.mockResolvedValue(
      new Response("<html>Bad gateway</html>", { status: 502, headers: { "content-type": "text/html" } }),
    );

    const result = await apiRequest("/vocabulary", dataSchema, { method: "POST", body: {} });

    expect(result).toMatchObject({ ok: false, error: { message: expect.stringContaining("読み取れません") } });
    expect(reload).not.toHaveBeenCalled();
  });

  it.each([
    ["an HTML login page", htmlResponse],
    ["an opaque redirect", opaqueRedirect],
  ])("reloads the page instead of throwing on %s", async (_label, createResponse) => {
    fetchMock.mockResolvedValue(createResponse());

    const result = await apiRequest("/vocabulary", dataSchema);

    expect(result).toMatchObject({ ok: false, error: { message: expect.stringContaining("再読み込み") } });
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("does not reload again right after a reload, to avoid a reload loop", async () => {
    fetchMock.mockImplementation(async () => htmlResponse());

    await apiRequest("/vocabulary", dataSchema);
    await apiRequest("/vocabulary", dataSchema);

    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("still reloads when sessionStorage is unavailable", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    fetchMock.mockResolvedValue(htmlResponse());

    await apiRequest("/vocabulary", dataSchema);

    expect(reload).toHaveBeenCalledTimes(1);
  });
});
