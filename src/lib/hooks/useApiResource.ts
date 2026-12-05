"use client";

import { useCallback, useEffect, useState } from "react";
import type { ApiResult } from "../api-client";

/**
 * API からデータを読み込む小さなフック。読み込み中・エラー・成功の3状態を返す。
 *
 * load は useCallback で安定させて渡すこと。load が変わる（ページ送り等）と
 * 読み込み直し、その間は loading になる。
 */

export type ResourceState<T> =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "success"; data: T };

type Loader<T> = (signal: AbortSignal) => Promise<ApiResult<T>>;

interface Settled<T> {
  load: Loader<T>;
  attempt: number;
  state: ResourceState<T>;
}

const UNEXPECTED_ERROR_MESSAGE = "読み込みに失敗しました。";

function toState<T>(result: ApiResult<T>): ResourceState<T> {
  return result.ok ? { status: "success", data: result.data } : { status: "error", message: result.error.message };
}

export function useApiResource<T>(load: Loader<T>): { state: ResourceState<T>; reload: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<Settled<T> | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const settle = (state: ResourceState<T>) => {
      if (!controller.signal.aborted) setSettled({ load, attempt, state });
    };

    load(controller.signal).then(
      (result) => settle(toState(result)),
      (cause: unknown) => {
        console.error("failed to load resource", cause);
        settle({ status: "error", message: UNEXPECTED_ERROR_MESSAGE });
      },
    );
    return () => controller.abort();
  }, [load, attempt]);

  const reload = useCallback(() => setAttempt((current) => current + 1), []);

  // 今の load / attempt に対する結果が出るまでは loading として扱う。
  const isCurrent = settled !== null && settled.load === load && settled.attempt === attempt;
  return { state: isCurrent ? settled.state : { status: "loading" }, reload };
}
