"use client";

import { useState, type FormEvent } from "react";
import { z } from "zod";
import {
  CORE_IMAGE_MAX_LENGTH,
  MEANING_MAX_LENGTH,
  SOURCE_MAX_LENGTH,
  WORD_MAX_LENGTH,
  WORD_TYPES,
  vocabularyInputSchema,
  type Vocabulary,
  type VocabularyInput,
  type WordType,
} from "@shared/schemas/vocabulary";
import type { ApiResult } from "@/lib/api-client";
import { ExamplesField } from "./ExamplesField";
import { FieldError, LABEL_CLASS_NAME } from "./FieldError";
import { TextField } from "./TextField";

export interface VocabularyFormValues {
  word: string;
  wordType: WordType;
  meaning: string;
  coreImage: string;
  examples: string[];
  source: string;
}

interface VocabularyFormProps {
  initialValue?: Vocabulary;
  submitLabel: string;
  /** 検証済みの入力を送る。成功時の画面遷移は呼び出し側が行う。 */
  onSubmit: (input: VocabularyInput) => Promise<ApiResult<unknown>>;
}

type FieldErrors = Record<string, string[] | undefined>;

const EMPTY_VALUES: VocabularyFormValues = {
  word: "",
  wordType: "word",
  meaning: "",
  coreImage: "",
  examples: [],
  source: "",
};

export const WORD_TYPE_LABELS: Record<WordType, string> = { word: "単語", idiom: "イディオム" };

const LOCAL_VALIDATION_MESSAGE = "入力内容を確認してください。";

function toFormValues(vocabulary: Vocabulary | undefined): VocabularyFormValues {
  if (!vocabulary) return EMPTY_VALUES;
  return {
    word: vocabulary.word,
    wordType: vocabulary.wordType,
    meaning: vocabulary.meaning,
    coreImage: vocabulary.coreImage ?? "",
    examples: [...vocabulary.examples],
    source: vocabulary.source ?? "",
  };
}

/** 未入力のまま残った例文の欄は送らない。 */
function toInput(values: VocabularyFormValues) {
  return { ...values, examples: values.examples.filter((example) => example.trim() !== "") };
}

/** 単語の登録・編集フォーム。検証はサーバーと同じ Zod スキーマで先に行う。 */
export function VocabularyForm({ initialValue, submitLabel, onSubmit }: VocabularyFormProps) {
  const [values, setValues] = useState<VocabularyFormValues>(() => toFormValues(initialValue));
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const setField = <K extends keyof VocabularyFormValues>(key: K, value: VocabularyFormValues[K]) =>
    setValues((current) => ({ ...current, [key]: value }));

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    const parsed = vocabularyInputSchema.safeParse(toInput(values));
    if (!parsed.success) {
      setFieldErrors(z.flattenError(parsed.error).fieldErrors);
      setFormError(LOCAL_VALIDATION_MESSAGE);
      return;
    }

    setIsSubmitting(true);
    setFieldErrors({});
    setFormError(null);
    const result = await onSubmit(parsed.data);
    if (!result.ok) {
      setFieldErrors(result.error.fields ?? {});
      setFormError(result.error.message);
      setIsSubmitting(false);
    }
    // 成功時は呼び出し側が遷移する。遷移までの間に二重送信されないよう無効のままにする。
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
      <TextField
        id="word"
        label="単語・イディオム（必須）"
        value={values.word}
        maxLength={WORD_MAX_LENGTH}
        errors={fieldErrors.word}
        onChange={(value) => setField("word", value)}
      />

      <fieldset>
        <legend className={LABEL_CLASS_NAME}>種別</legend>
        <div className="flex gap-4">
          {WORD_TYPES.map((wordType) => (
            <label key={wordType} className="flex items-center gap-1">
              <input
                type="radio"
                name="wordType"
                value={wordType}
                checked={values.wordType === wordType}
                onChange={() => setField("wordType", wordType)}
              />
              {WORD_TYPE_LABELS[wordType]}
            </label>
          ))}
        </div>
        <FieldError id="wordType-error" messages={fieldErrors.wordType} />
      </fieldset>

      <TextField
        id="meaning"
        label="意味（必須）"
        value={values.meaning}
        maxLength={MEANING_MAX_LENGTH}
        errors={fieldErrors.meaning}
        onChange={(value) => setField("meaning", value)}
        isMultiline
      />

      <TextField
        id="coreImage"
        label="コアイメージ（任意）"
        value={values.coreImage}
        maxLength={CORE_IMAGE_MAX_LENGTH}
        errors={fieldErrors.coreImage}
        onChange={(value) => setField("coreImage", value)}
        isMultiline
      />

      <ExamplesField
        examples={values.examples}
        errors={fieldErrors.examples}
        onChange={(examples) => setField("examples", examples)}
      />

      <TextField
        id="source"
        label="出典（任意・どこで見聞きしたか）"
        value={values.source}
        maxLength={SOURCE_MAX_LENGTH}
        errors={fieldErrors.source}
        onChange={(value) => setField("source", value)}
      />

      {formError && (
        <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          {formError}
        </p>
      )}

      <button
        type="submit"
        disabled={isSubmitting}
        className="rounded-md bg-zinc-900 px-4 py-2 font-medium text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
      >
        {isSubmitting ? "送信中…" : submitLabel}
      </button>
    </form>
  );
}
