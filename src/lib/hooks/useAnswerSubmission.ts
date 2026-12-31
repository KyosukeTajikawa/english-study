"use client";

import { useCallback, useRef, useState } from "react";
import type { AnswerResult } from "@shared/schemas/study";
import { submitAnswer } from "@/lib/api/answer";

/**
 * 1問の解答の送信状態（doc/steps/07-study-screen.md の 5）。
 *
 * 解答前 → 送信中 → 解答済み。送信に失敗したら failed になり、同じ選択肢で再試行するか、
 * 選び直して送れる。エラーは state に残し、黙って握りつぶさない。
 *
 * ★ 問題ごとに状態を持つので、問題が変わるときは呼び出し側で key を変えて作り直すこと。
 * ★ 二重送信は ref でも防ぐ。state は次の描画まで変わらないため、同じタイミングの
 *   2回のクリックが両方とも「解答前」に見えてしまう。
 */

export type AnswerState =
  | { status: "unanswered" }
  | { status: "submitting"; choice: string }
  | { status: "failed"; choice: string; message: string }
  | { status: "answered"; choice: string; result: AnswerResult };

interface AnswerTarget {
  questionId: string;
  dailySetId: string;
}

const UNEXPECTED_ERROR_MESSAGE = "解答を送信できませんでした。もう一度お試しください。";

export function useAnswerSubmission({ questionId, dailySetId }: AnswerTarget): {
  state: AnswerState;
  submit: (choice: string) => void;
  retry: () => void;
} {
  const [state, setState] = useState<AnswerState>({ status: "unanswered" });
  const isLockedRef = useRef(false);

  const submit = useCallback(
    (choice: string) => {
      if (isLockedRef.current) return;
      isLockedRef.current = true;
      setState({ status: "submitting", choice });

      submitAnswer({ questionId, dailySetId, answer: choice }).then(
        (result) => {
          if (result.ok) {
            // 解答済みになったら以降の送信は受け付けない（ロックを解かない）。
            setState({ status: "answered", choice, result: result.data });
            return;
          }
          isLockedRef.current = false;
          setState({ status: "failed", choice, message: result.error.message });
        },
        (cause: unknown) => {
          console.error("failed to submit the answer", cause);
          isLockedRef.current = false;
          setState({ status: "failed", choice, message: UNEXPECTED_ERROR_MESSAGE });
        },
      );
    },
    [questionId, dailySetId],
  );

  const retry = useCallback(() => {
    if (state.status === "failed") submit(state.choice);
  }, [state, submit]);

  return { state, submit, retry };
}
