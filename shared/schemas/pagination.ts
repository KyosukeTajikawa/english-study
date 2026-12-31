import { z } from "zod";

/**
 * 一覧 API 共通のページング（limit / offset）。単語帳と学習履歴で共用する。
 * クエリは文字列で届くので数値に変換する。
 */

/** 1ページあたりの件数の既定値と上限。上限が無いと不要に重いクエリを許す。 */
export const LIST_LIMIT_DEFAULT = 20;
export const LIST_LIMIT_MAX = 100;

export const paginationQuerySchema = z.object({
  limit: z.coerce
    .number({ error: "limit は数値で指定してください。" })
    .int({ error: "limit は整数で指定してください。" })
    .min(1, { error: "limit は1以上で指定してください。" })
    .max(LIST_LIMIT_MAX, { error: `limit は${LIST_LIMIT_MAX}以下で指定してください。` })
    .default(LIST_LIMIT_DEFAULT),
  offset: z.coerce
    .number({ error: "offset は数値で指定してください。" })
    .int({ error: "offset は整数で指定してください。" })
    .min(0, { error: "offset は0以上で指定してください。" })
    .default(0),
});

export type PaginationQuery = z.output<typeof paginationQuerySchema>;
