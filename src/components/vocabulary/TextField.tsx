import { FieldError, INPUT_CLASS_NAME, LABEL_CLASS_NAME } from "./FieldError";

interface TextFieldProps {
  id: string;
  label: string;
  value: string;
  maxLength: number;
  errors: readonly string[] | undefined;
  onChange: (value: string) => void;
  /** true なら textarea にする。 */
  isMultiline?: boolean;
}

/** ラベル・入力欄・フィールド別エラーをまとめた1項目。 */
export function TextField({ id, label, value, maxLength, errors, onChange, isMultiline = false }: TextFieldProps) {
  const errorId = `${id}-error`;
  const common = {
    id,
    value,
    maxLength,
    "aria-invalid": Boolean(errors),
    "aria-describedby": errors ? errorId : undefined,
    className: INPUT_CLASS_NAME,
  };

  return (
    <div>
      <label htmlFor={id} className={LABEL_CLASS_NAME}>
        {label}
      </label>
      {isMultiline ? (
        <textarea {...common} rows={2} onChange={(event) => onChange(event.target.value)} />
      ) : (
        <input {...common} type="text" onChange={(event) => onChange(event.target.value)} />
      )}
      <FieldError id={errorId} messages={errors} />
    </div>
  );
}
