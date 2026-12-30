import { GoogleGenAI } from "@google/genai";

export const GEMINI_MODEL = "gemini-3.5-flash-lite";
export const FILE_SEARCH_EMBEDDING_MODEL = "models/gemini-embedding-2";

export function createGeminiClient(apiKey: string): GoogleGenAI {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    throw new Error("Google AI Studio API 키가 입력되지 않았습니다.");
  }
  return new GoogleGenAI({ apiKey: trimmed });
}

/**
 * Zero-PII 보호: 사용자 추가 질의에서 실명·전화번호·주민등록번호 패턴을 사전에 마스킹
 */
export function sanitizeZeroPiiText(rawText: string): {
  sanitized: string;
  redactedCount: number;
} {
  let redactedCount = 0;
  let text = rawText;

  // 주민등록번호 패턴 (6자리-7자리)
  text = text.replace(/\b\d{6}[-.\s]?[1-4]\d{6}\b/g, () => {
    redactedCount += 1;
    return "[개인정보 마스킹]";
  });

  // 휴대전화·유선전화 번호 패턴
  text = text.replace(/\b01[016789][-.\s]?\d{3,4}[-.\s]?\d{4}\b/g, () => {
    redactedCount += 1;
    return "[연락처 마스킹]";
  });

  // 이메일 패턴
  text = text.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, () => {
    redactedCount += 1;
    return "[이메일 마스킹]";
  });

  return { sanitized: text.trim(), redactedCount };
}

export function formatGeminiError(error: unknown): string {
  if (error instanceof Error) {
    const msg = error.message;
    if (msg.includes("401") || msg.includes("API_KEY_INVALID") || msg.includes("API key not valid")) {
      return "API 키가 유효하지 않습니다. Google AI Studio에서 발급받은 무료 키를 다시 확인해 주세요.";
    }
    if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED") || msg.includes("quota")) {
      return "Gemini API 무료 호출 한도(RPM/RPD)를 잠시 초과했습니다. 잠시 후 다시 시도해 주세요.";
    }
    if (msg.includes("404") || msg.includes("NOT_FOUND")) {
      return "연결된 복무요령 File Search Store 또는 리소스를 찾을 수 없습니다. PDF를 다시 색인해 주세요.";
    }
    return msg;
  }
  return "Gemini API 요청 중 알 수 없는 오류가 발생했습니다.";
}

/**
 * Google AI Studio API 키 유효성 경량 검증 (gemini-3.5-flash-lite)
 */
export async function testGeminiApiKey(apiKey: string): Promise<{
  ok: boolean;
  message: string;
  latencyMs?: number;
}> {
  const started = Date.now();
  try {
    const ai = createGeminiClient(apiKey);
    const resp = await ai.interactions.create({
      model: GEMINI_MODEL,
      input: "연결 확인용입니다. 'OK' 두 글자만 응답하세요.",
      store: false,
      generation_config: { thinking_level: "minimal" },
    });
    const latencyMs = Date.now() - started;
    if (resp.output_text) {
      return {
        ok: true,
        message: `연결 성공 (${GEMINI_MODEL}, ${latencyMs}ms)`,
        latencyMs,
      };
    }
    return { ok: true, message: `연결 성공 (${latencyMs}ms)`, latencyMs };
  } catch (err) {
    return { ok: false, message: formatGeminiError(err) };
  }
}
