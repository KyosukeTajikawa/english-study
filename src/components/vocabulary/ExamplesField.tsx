"use client";

import { EXAMPLE_MAX_LENGTH, EXAMPLES_MAX_COUNT } from "@shared/schemas/vocabulary";
import { FieldError, INPUT_CLASS_NAME, LABEL_CLASS_NAME } from "./FieldError";

interface ExamplesFieldProps {
  examples: readonly string[];
  errors: readonly string[] | undefined;
  onChange: (examples: string[]) => void;
}

const ERROR_ID = "examples-error";

/**
 * 例文の入力欄（0〜5件）。
 * ★ 配列は不変に更新する（map / filter / スプレッド）。push / splice を使わない。
 */
export function ExamplesField({ examples, errors, onChange }: ExamplesFieldProps) {
  const canAdd = examples.length < EXAMPLES_MAX_COUNT;

  const updateAt = (target: number, value: string) =>
    onChange(examples.map((example, index) => (index === target ? value : example)));
  const removeAt = (target: number) => onChange(examples.filter((_, index) => index !== target));
  const add = () => onChange([...examples, ""]);

  return (
    <fieldset>
      <legend className={LABEL_CLASS_NAME}>
        例文（任意・{EXAMPLES_MAX_COUNT}件まで）
      </legend>
      <ul className="flex flex-col gap-2">
        {examples.map((example, index) => (
          <li key={index} className="flex gap-2">
            <input
              type="text"
              aria-label={`例文 ${index + 1}`}
              aria-describedby={errors ? ERROR_ID : undefined}
              value={example}
              maxLength={EXAMPLE_MAX_LENGTH}
              onChange={(event) => updateAt(index, event.target.value)}
              className={INPUT_CLASS_NAME}
            />
            <button
              type="button"
              onClick={() => removeAt(index)}
              aria-label={`例文 ${index + 1} を削除`}
              className="shrink-0 rounded-md border border-zinc-300 px-3 text-sm dark:border-zinc-700"
            >
              削除
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={add}
        disabled={!canAdd}
        className="mt-2 text-sm text-blue-700 underline disabled:text-zinc-400 disabled:no-underline dark:text-blue-400"
      >
        例文を追加
      </button>
      <FieldError id={ERROR_ID} messages={errors} />
    </fieldset>
  );
}
