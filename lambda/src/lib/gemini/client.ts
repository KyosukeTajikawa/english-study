import { GoogleGenAI } from "@google/genai";
import { GEMINI_MODEL } from "../constants.js";
import { GENERATED_QUESTIONS_JSON_SCHEMA } from "./schema.js";

/**
 * Gemini クライアント（外部依存。テストでは必ずモックする）。
 *
 * ★ 呼び出しと検証を分けている。ここは「文字列を受け取って返す」だけで、
 *   JSON.parse・Zod 検証・再試行は generate.ts が持つ。
 * ★ API キーは引数で受け取る。SSM からの取得は、生成を呼ぶハンドラを作る
 *   ステップ（8・9）で secrets.ts に GEMINI_API_KEY を足して行う。
 */

/** プロンプトを送り、モデルの応答本文（JSON 文字列のはず）を返す。 */
export type GenerateJson = (prompt: string, signal: AbortSignal) => Promise<string>;

export function createGeminiGenerateJson(apiKey: string): GenerateJson {
  const client = new GoogleGenAI({ apiKey });

  return async (prompt, signal) => {
    const response = await client.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseJsonSchema: GENERATED_QUESTIONS_JSON_SCHEMA,
        abortSignal: signal,
      },
    });
    const text = response.text;
    if (!text) {
      throw new Error("Gemini returned an empty response");
    }
    return text;
  };
}
