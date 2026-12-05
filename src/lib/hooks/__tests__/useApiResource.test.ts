import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ApiResult } from "../../api-client";
import { useApiResource } from "../useApiResource";

describe("useApiResource", () => {
  it("starts loading and then exposes the data", async () => {
    // Arrange
    const load = vi.fn().mockResolvedValue({ ok: true, data: "hello" });

    // Act
    const { result } = renderHook(() => useApiResource(load));

    // Assert
    expect(result.current.state).toEqual({ status: "loading" });
    await waitFor(() => expect(result.current.state).toEqual({ status: "success", data: "hello" }));
  });

  it("exposes the API error message", async () => {
    const load = vi.fn().mockResolvedValue({ ok: false, error: { message: "失敗しました。" } });

    const { result } = renderHook(() => useApiResource(load));

    await waitFor(() => expect(result.current.state).toEqual({ status: "error", message: "失敗しました。" }));
  });

  it("turns an unexpected rejection into an error state", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const load = vi.fn().mockRejectedValue(new Error("boom"));

    const { result } = renderHook(() => useApiResource(load));

    await waitFor(() => expect(result.current.state.status).toBe("error"));
  });

  it("loads again on reload", async () => {
    const load = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, data: 1 })
      .mockResolvedValueOnce({ ok: true, data: 2 });
    const { result } = renderHook(() => useApiResource(load));
    await waitFor(() => expect(result.current.state).toEqual({ status: "success", data: 1 }));

    act(() => result.current.reload());

    expect(result.current.state).toEqual({ status: "loading" });
    await waitFor(() => expect(result.current.state).toEqual({ status: "success", data: 2 }));
  });

  it("ignores a result that arrives after unmount", async () => {
    let resolve: (value: ApiResult<string>) => void = () => {};
    const load = vi.fn<(signal: AbortSignal) => Promise<ApiResult<string>>>(
      () => new Promise((done) => (resolve = done)),
    );
    const { unmount } = renderHook(() => useApiResource(load));

    unmount();
    resolve({ ok: true, data: "late" });

    expect(load.mock.calls[0]?.[0]).toHaveProperty("aborted", true);
  });
});
