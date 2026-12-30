import type { FileSearchAnnotationCitation } from "../../types/leaveCalc";
import {
  createGeminiClient,
  GEMINI_MODEL,
  sanitizeZeroPiiText,
} from "./geminiClient";
import { extractFileCitationsFromInteraction } from "./manualStoreService";

export interface ManualQaTurnResponse {
  interactionId: string;
  answerText: string;
  citations: FileSearchAnnotationCitation[];
  redactedPiiCount: number;
}

/**
 * 복무요령 PDF 다중 턴 Q&A 상담 서비스
 * - 공식 도구 제약 준수: file_search 단독 사용
 * - previous_interaction_id로 대화 문맥을 유지하되 매 턴 tools를 반드시 재명시
 */
export async function askManualQaTurn(params: {
  apiKey: string;
  manualStoreName: string;
  question: string;
  previousInteractionId?: string | null;
}): Promise<ManualQaTurnResponse> {
  const { apiKey, manualStoreName, question, previousInteractionId } = params;
  const ai = createGeminiClient(apiKey);
  const { sanitized, redactedCount } = sanitizeZeroPiiText(question);

  if (!sanitized) {
    throw new Error("질문 내용을 입력해 주세요.");
  }

  const prompt = previousInteractionId
    ? `후속 익명 질문: ${sanitized}\n반드시 업로드된 「교원 복무업무 처리요령」 PDF 근거에 기반해 간결하고 정확하게 답변하고, 문서에 없는 내용은 추측하지 말고 소속 교육청 확인 필요로 안내해 주세요.`
    : `당신은 대한민국 초·중등 교원 복무업무 처리요령 전문 상담관입니다.
업로드된 「교원 복무업무 처리요령」 PDF를 검색하여 아래 익명 질문에 대해 적용되는 조항·핵심 결론·유의사항을 한국어로 명쾌하게 답변해 주세요.
문서에 직접 근거가 없으면 절대 추측하지 말고 '업로드된 복무요령 문서에서 직접 근거를 찾지 못함'을 밝혀 주세요.

익명 질문: ${sanitized}`;

  const interaction = await ai.interactions.create({
    model: GEMINI_MODEL,
    input: prompt,
    ...(previousInteractionId
      ? { previous_interaction_id: previousInteractionId }
      : {}),
    tools: [
      {
        type: "file_search",
        file_search_store_names: [manualStoreName],
      },
    ],
    generation_config: {
      thinking_level: "minimal",
    },
  });

  const citations = extractFileCitationsFromInteraction(
    interaction as Parameters<typeof extractFileCitationsFromInteraction>[0]
  );

  return {
    interactionId: interaction.id,
    answerText:
      interaction.output_text?.trim() ||
      "업로드된 복무요령 문서에서 답변 본문을 생성하지 못했습니다.",
    citations,
    redactedPiiCount: redactedCount,
  };
}
