/**
 * 出題エンジンの定数（doc/steps/06-question-engine.md の 1）。
 * マジックナンバーを各ファイルに散らさず、ここに集約する。
 */

// ---- 出題 ----

/** 同じ問題を再出題しない日数。 */
export const MIN_REPEAT_INTERVAL_DAYS = 7;

/** 1単語あたり溜めておきたい問題数。夜間バッチはここまで生成する。 */
export const TARGET_QUESTIONS_PER_VOCABULARY = 10;

/** 1セット内に同じ単語から出す問題数の上限。単語が少ないときに同じ単語ばかり並ぶのを防ぐ。 */
export const MAX_QUESTIONS_PER_VOCABULARY_PER_SET = 2;

/** この回数以上正解した問題は「定着済み」として後回しにする。 */
export const MASTERY_CORRECT_COUNT = 5;

/** 復習1回あたりの出題数。 */
export const DAILY_QUESTION_COUNT = 10;

// ---- Gemini ----

/**
 * 使用するモデル。
 * ★ gemini-2.5-flash-lite は新規ユーザーに提供されない（モデル一覧に出ても 404）。
 *   ステップ2で疎通を確認したモデルを使う（doc/steps/02-smoke-test.md）。
 */
export const GEMINI_MODEL = "gemini-3.5-flash-lite";

/** 生成の再試行回数。 */
export const GEMINI_MAX_RETRIES = 3;

/** 1回の生成のタイムアウト。 */
export const GEMINI_TIMEOUT_MS = 10_000;

/** 再試行を含めた合計時間の上限。ブラウザが待つ経路で、これを超えたらフォールバックへ倒す。 */
export const GEMINI_TOTAL_BUDGET_MS = 30_000;

/** 1日あたりの Gemini 呼び出し上限（ユーザー単位）。 */
export const GEMINI_DAILY_CALL_LIMIT = 30;

/**
 * 1日あたりの Gemini 呼び出し上限（アプリ全体）。
 * ★ 無料枠は API キー単位の共有リソース。ユーザー単位の上限だけでは人数分すり抜ける。
 */
export const GEMINI_GLOBAL_DAILY_LIMIT = 100;

/** この回数連続で生成に失敗した単語は、生成対象から外す。 */
export const MAX_GENERATION_FAILURES = 3;

/** 再試行の待ち時間の基準。1回目の後に 1倍、2回目の後に 2倍、と指数的に延ばす。 */
export const GEMINI_RETRY_BASE_DELAY_MS = 1_000;

/** プロンプトに載せる既存問題の要約の長さ。全文を載せるとトークンを浪費する。 */
export const EXISTING_PROMPT_SUMMARY_LENGTH = 60;

/** Gemini の日次上限のバケット名（RateLimit / GlobalRateLimit の bucket 列）。 */
export const GEMINI_BUDGET_BUCKET = "gemini";
