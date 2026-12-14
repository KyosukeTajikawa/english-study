import { z } from "zod";
import type { ApiError, ApiResponse } from "@shared/types";

/**
 * Lambda の API を呼ぶ fetch のラッパー。エラーは例外ではなく戻り値で返す。
 *
 * ★ ベースパスは相対の /api。Function URL をフロントに埋め込まない
 *   （CLAUDE.md の必須ルール 8。/api は Pages Functions が中継する）。
 *
 * ★ Cloudflare Access のセッション切れ（doc/steps/05-vocabulary.md の 6）:
 *   セッションが切れると /api/* はログインページへのリダイレクトになる。
 *   JSON として読もうとすると例外になり、画面が「不明なエラー」で止まる。
 *   リダイレクトや JSON 以外の応答を検出したらページを再読み込みし、
 *   トップレベルの遷移として Access のログインフローに乗せる。
 *
 *   なぜ「画面は出ているのに fetch だけ失敗する」のか:
 *   Access がログインを確認するのは、リクエストが Cloudflare に届いたときだけ。
 *   ところが画面（HTML/JS）は Cloudflare を通らずに表示されることがある。
 *   - 通知タップは、開きっぱなしの昨日のタブを前面に出すだけで、ページを読み込み直さない
 *   - ブラウザのキャッシュ（ホーム画面に追加した PWA では特に）から画面を表示する
 *   どちらもログインを確認しないまま画面が動き出し、毎回 Cloudflare に取りに行く
 *   /api/* だけが期限切れで止められる。fetch はログイン画面を受け取っても
 *   表示できないので、reload() で Cloudflare からページを取り直させ、
 *   ログイン画面を出す。ログインし直せば JWT が更新され、以降の fetch は通る。
 */

export type ApiResult<T> = ApiResponse<T>;

export interface ApiRequestOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  /** JSON にして送る本文。 */
  body?: unknown;
  signal?: AbortSignal;
}

const API_BASE_PATH = "/api";

const NETWORK_ERROR_MESSAGE = "通信に失敗しました。接続を確認してもう一度お試しください。";
const INVALID_RESPONSE_MESSAGE = "サーバーの応答を読み取れませんでした。時間をおいてもう一度お試しください。";
const SESSION_EXPIRED_MESSAGE = "ログインの有効期限が切れました。ページを再読み込みしています…";

/** 再読み込みを繰り返さないための間隔。直前に再読み込みしていたら今回は控える。 */
const RELOAD_COOLDOWN_MS = 30_000;
const RELOADED_AT_KEY = "api-client:session-reloaded-at";

/** テストで差し替えられるよう、オブジェクト経由で呼ぶ。 */
export const sessionRecovery = {
  reload(): void {
    window.location.reload();
  },
};

const apiErrorSchema = z.object({
  message: z.string(),
  fields: z.record(z.string(), z.array(z.string())).optional(),
});

const envelopeSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), data: z.unknown() }),
  z.object({ ok: z.literal(false), error: apiErrorSchema }),
]);

function failure(message: string): { ok: false; error: ApiError } {
  return { ok: false, error: { message } };
}

export async function apiRequest<T>(
  path: string,
  schema: z.ZodType<T>,
  { method = "GET", body, signal }: ApiRequestOptions = {},
): Promise<ApiResult<T>> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_PATH}${path}`, {
      method,
      headers: buildHeaders(body !== undefined),
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: "same-origin",
      // リダイレクト自体を止める設定ではなく、ブラウザーが移動先へ自動で進むのを止める設定。
      // リダイレクトの返事は JavaScript から詳しく読めず、response.type が "opaqueredirect" になる。
      // それを検出して、Access のログイン画面へのリダイレクトならページ再読み込みでログインフローに乗せる。
      redirect: "manual",
      signal,
    });
  } catch {
    return failure(NETWORK_ERROR_MESSAGE);
  }

  if (isSessionExpired(response)) {
    recoverSession();
    return failure(SESSION_EXPIRED_MESSAGE);
  }

  return readEnvelope(response, schema);
}

function buildHeaders(hasBody: boolean): HeadersInit {
  return hasBody
    ? { accept: "application/json", "content-type": "application/json" }
    : { accept: "application/json" };
}

/**
 * Access のリダイレクト、またはログインページ（成功ステータスの HTML）かどうか。
 * ★ 502 / 504 などの HTML のエラーページはセッション切れとして扱わない。
 *   再読み込みすると、実は成功していた登録の結果が失われ、二重登録を招く。
 */
function isSessionExpired(response: Response): boolean {
  if (response.type === "opaqueredirect") return true;
  const contentType = response.headers.get("content-type") ?? "";
  return response.ok && contentType.includes("text/html");
}

async function readEnvelope<T>(response: Response, schema: z.ZodType<T>): Promise<ApiResult<T>> {
  let json: unknown;
  try {
    json = await response.json();
  } catch {
    return failure(INVALID_RESPONSE_MESSAGE);
  }

  const envelope = envelopeSchema.safeParse(json);
  if (!envelope.success) {
    console.error("unexpected API response shape", { status: response.status });
    return failure(INVALID_RESPONSE_MESSAGE);
  }
  if (!envelope.data.ok) {
    return { ok: false, error: envelope.data.error };
  }

  const data = schema.safeParse(envelope.data.data);
  if (!data.success) {
    console.error("API response did not match the schema", z.flattenError(data.error));
    return failure(INVALID_RESPONSE_MESSAGE);
  }
  return { ok: true, data: data.data };
}

/** ログインフローに乗せるため再読み込みする。短時間に繰り返さない。 */
function recoverSession(): void {
  const now = Date.now();
  const lastReloadedAt = readReloadedAt();
  if (lastReloadedAt !== null && now - lastReloadedAt < RELOAD_COOLDOWN_MS) {
    return;
  }
  writeReloadedAt(now);
  sessionRecovery.reload();
}

function readReloadedAt(): number | null {
  try {
    const value = window.sessionStorage.getItem(RELOADED_AT_KEY);
    return value === null ? null : Number(value);
  } catch {
    // ストレージが使えない環境でも復帰動作自体は行う。
    return null;
  }
}

function writeReloadedAt(timestamp: number): void {
  try {
    window.sessionStorage.setItem(RELOADED_AT_KEY, String(timestamp));
  } catch {
    // 記録できなくても再読み込みはする。
  }
}
