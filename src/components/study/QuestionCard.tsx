"use client";

import { useState } from "react";
import type { QuestionFormat } from "@shared/schemas/question-format";
import type { QuestionForClient } from "@shared/schemas/study";
import type { AnswerState } from "@/lib/hooks/useAnswerSubmission";
import { shuffleChoices } from "@/lib/study/shuffle";

/**
 * 問題と選択肢（doc/steps/07-study-screen.md）。ステップ8の /review から使う。
 *
 * - 選択肢を押すとすぐ onSelect(値) を呼ぶ。送信は呼び出し側（useAnswerSubmission）が担う
 * - 送信中・解答済みは選択肢をすべて無効にする（二重送信の防止）。失敗時は選び直せる
 * - 問題文・選択肢は Gemini が生成したテキスト。★ dangerouslySetInnerHTML を使わず、
 *   常にテキストとして描画する（Markdown 表示を足すときもこの制約を守ること）
 */

const INSTRUCTIONS: Readonly<Record<QuestionFormat, string>> = {
  "meaning-to-word": "当てはまる英語を選んでください。",
  "word-to-meaning": "この文での意味を選んでください。",
  "fill-in-blank": "空欄に入る語句を選んでください。",
};

interface QuestionCardProps {
  question: QuestionForClient;
  state: AnswerState;
  onSelect: (choice: string) => void;
}

/** 問題が変わったら作り直し、選択肢を並べ直す（key で内部の状態を捨てる）。 */
export function QuestionCard(props: QuestionCardProps) {
  return <QuestionCardBody key={props.question.id} {...props} />;
}

function QuestionCardBody({ question, state, onSelect }: QuestionCardProps) {
  // 並びは最初の描画で一度だけ決める。再描画のたびに変わると押す位置がずれる。
  const [choices] = useState(() => shuffleChoices(question.choices, Math.random));
  const isDisabled = state.status === "submitting" || state.status === "answered";

  return (
    <section aria-label="問題" className="rounded-lg border border-zinc-200 p-5 dark:border-zinc-800">
      <p className="text-sm text-zinc-500">{INSTRUCTIONS[question.format]}</p>
      <p className="mt-2 text-lg break-words whitespace-pre-wrap">{question.prompt}</p>
      <div role="group" aria-label="選択肢" className="mt-5 grid gap-2">
        {choices.map((choice) => (
          <button
            key={choice}
            type="button"
            onClick={() => onSelect(choice)}
            disabled={isDisabled}
            className={`flex items-center justify-between gap-3 rounded-md border px-4 py-3 text-left break-words disabled:cursor-default ${choiceClassName(choice, state)}`}
          >
            <span>{choice}</span>
            <ChoiceBadge choice={choice} state={state} />
          </button>
        ))}
      </div>
    </section>
  );
}

type ChoiceMark = "correct" | "wrong" | "submitting" | null;

function markOf(choice: string, state: AnswerState): ChoiceMark {
  if (state.status === "submitting") return choice === state.choice ? "submitting" : null;
  if (state.status !== "answered") return null;
  if (choice === state.result.correctAnswer) return "correct";
  return choice === state.choice ? "wrong" : null;
}

const MARK_CLASS_NAMES: Readonly<Record<Exclude<ChoiceMark, null>, string>> = {
  correct: "border-green-500 bg-green-50 dark:bg-green-950",
  wrong: "border-red-500 bg-red-50 dark:bg-red-950",
  submitting: "border-zinc-900 dark:border-zinc-100",
};

function choiceClassName(choice: string, state: AnswerState): string {
  const mark = markOf(choice, state);
  return mark ? MARK_CLASS_NAMES[mark] : "border-zinc-300 dark:border-zinc-700";
}

/** 色だけに頼らず、文字でも正誤を示す。 */
const MARK_LABELS: Readonly<Record<Exclude<ChoiceMark, null>, string>> = {
  correct: "正解",
  wrong: "あなたの解答",
  submitting: "送信中…",
};

function ChoiceBadge({ choice, state }: { choice: string; state: AnswerState }) {
  const mark = markOf(choice, state);
  if (!mark) return null;
  return <span className="shrink-0 text-xs font-medium">{MARK_LABELS[mark]}</span>;
}
