import {
  stage1ManualCitationJsonSchema,
  stage1ManualZodSchema,
  stage2AuditJsonSchema,
  stage2AuditZodSchema,
} from "../../schemas/leaveSchemas";
import type {
  CombinedAiAuditResult,
  LeaveCalcResult,
  Stage1ManualResult,
  Stage2AuditResult,
} from "../../types/leaveCalc";
import {
  createGeminiClient,
  GEMINI_MODEL,
  sanitizeZeroPiiText,
} from "./geminiClient";
import { extractFileCitationsFromInteraction } from "./manualStoreService";

export interface AuditPipelineProgress {
  stage: "stage1_file_search" | "stage2_code_execution" | "done";
  message: string;
}

function parseJsonResponseSafely<T>(rawText: string | null | undefined): T {
  const trimmed = (rawText ?? "").trim();
  if (!trimmed) {
    throw new Error("Gemini 응답 본문이 비어 있습니다.");
  }
  const cleaned = trimmed
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  return JSON.parse(cleaned) as T;
}

/**
 * Stage 1: file_search 단독 호출 (공식 제약 준수 — code_execution/google_search와 절대 동시 결합하지 않음)
 * - 업로드된 「교원 복무업무 처리요령」 PDF에서 원문 조항, 병행 가능 여부, 필수 증빙 + file_citation 추출
 */
export async function runStage1ManualSearch(params: {
  apiKey: string;
  manualStoreName: string;
  localResult: LeaveCalcResult;
  customQuestion?: string;
  hasMultipleScopes?: boolean;
}): Promise<Stage1ManualResult> {
  const { apiKey, manualStoreName, localResult, customQuestion, hasMultipleScopes } = params;
  const ai = createGeminiClient(apiKey);

  const sanitizedQ = customQuestion ? sanitizeZeroPiiText(customQuestion).sanitized : "";

  const prompt = `당신은 대한민국 초·중등 교원 복무업무 처리요령 전문 검토관입니다.
아래 익명 복무 조건에 대해 업로드된 「교원 복무업무 처리요령」 PDF에서 직접 적용되는 근거 조항, 병행 사용 가능/제한/불가 예외 규정, 필수 증빙서류를 원문 그대로 발췌해 JSON으로 반환해 주세요.

[익명 복무 조건]
- 복무 분류: ${localResult.categoryLabel} (${localResult.subtypeLabel})
- 시뮬레이션 요약: ${localResult.anonymousScenarioSummary}
- 공휴일 적용 규칙: ${localResult.holidayRuleLabel}
${sanitizedQ ? `- 추가 실무 질의(익명): ${sanitizedQ}` : ""}
${
  hasMultipleScopes
    ? `- 다중 문서 비교 요청: 교육부 표준 복무요령과 시도교육청/학교 내부 규정이 함께 색인되어 있습니다. 두 문서 간 기준 차이가 있거나 지역 특례가 있다면 regionalDiffNote에 명확히 비교 정리하고 각 excerpt의 sourceScope를 표기해 주세요.`
    : ""
}

[필수 규칙]
1. 반드시 업로드된 PDF 파일 검색 결과에 근거한 조항과 내용만 발췌할 것.
2. 문서에 직접적인 근거가 없으면 foundInManual: false로 표시하고 절대 추측하거나 지어내지 말 것.
3. 실명·학교명 등 개인정보는 출력에 포함하지 말 것.`;

  const interaction = await ai.interactions.create({
    model: GEMINI_MODEL,
    input: prompt,
    tools: [
      {
        type: "file_search",
        file_search_store_names: [manualStoreName],
      },
    ],
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: stage1ManualCitationJsonSchema,
    },
    generation_config: {
      thinking_level: "minimal",
    },
  });

  const rawJson = parseJsonResponseSafely<unknown>(interaction.output_text);
  const parsed = stage1ManualZodSchema.parse(rawJson);
  const fileCitations = extractFileCitationsFromInteraction(
    interaction as Parameters<typeof extractFileCitationsFromInteraction>[0]
  );

  return {
    ...parsed,
    fileCitations,
    rawText: interaction.output_text ?? undefined,
  };
}

/**
 * Stage 2: code_execution 단독 호출 (Stage 1과 완전 분리!)
 * - Python 코드 실행으로 Layer 1 로컬 계산 결과(일수·종료일·공휴일 제외/포함)를 교차 검산하고
 *   나이스(NEIS) 복무 상신 사유 2종과 최종 증빙 체크리스트를 생성
 */
export async function runStage2CrossCheckAndDraft(params: {
  apiKey: string;
  localResult: LeaveCalcResult;
  stage1: Stage1ManualResult;
  customQuestion?: string;
}): Promise<Stage2AuditResult> {
  const { apiKey, localResult, stage1, customQuestion } = params;
  const ai = createGeminiClient(apiKey);

  const sanitizedQ = customQuestion ? sanitizeZeroPiiText(customQuestion).sanitized : "";
  const holidayListText =
    localResult.holidaysInRange.length > 0
      ? localResult.holidaysInRange
          .map((h) => `${h.date}(${h.name}, 산입:${h.counted ? "포함" : "제외"})`)
          .join(", ")
      : "기간 내 법정 공휴일 없음";

  const prompt = `당신은 교원 복무 상신 검산 전문가입니다.
반드시 code_execution 도구(Python)를 실행하여 아래 로컬 계산 결과의 날짜·일수·공휴일 산입/제외 여부를 직접 검산한 뒤 JSON으로 최종 결과를 반환해 주세요.

[Layer 1 로컬 계산 결과]
- 복무 유형: ${localResult.categoryLabel} (${localResult.subtypeLabel})
- 시작일 ~ 종료일: ${localResult.startDate} ~ ${localResult.endDate} (복귀 예정일: ${localResult.returnToWorkDate})
- 적용 일수: ${localResult.appliedDays}일 (달력 경과: ${localResult.calendarSpanDays}일)
- 공휴일 규칙: ${localResult.holidayRuleLabel}
- 기간 내 공휴일: ${holidayListText}
- 산정 공식: ${localResult.formulaBreakdown.join(" / ")}
- 익명 조건: ${localResult.anonymousScenarioSummary}
${sanitizedQ ? `- 추가 질의: ${sanitizedQ}` : ""}

[Stage 1 복무요령 PDF 검색 요약]
- 문서 내 근거 발견: ${stage1.foundInManual ? "예" : "미확인"}
- 원문 요약: ${stage1.manualSummary}
- 병행 판정: ${stage1.concurrentRuleStatus} (${stage1.concurrentRuleReason})
- 발췌 조항: ${stage1.excerpts.map((e) => `[${e.articleOrPage}] ${e.heading}: ${e.quote}`).join(" | ") || "없음"}
- 복무요령 증빙: ${stage1.manualRequiredDocuments.join(", ") || "기본 체크리스트 참고"}

[지시사항]
1. Python 코드로 시작일~종료일 사이의 평일·주말·공휴일 수와 적용 일수를 검산하고 codeExecutionSummary에 검산 내역을 간략히 기재할 것.
2. 나이스(NEIS) 복무 상신 사유란에 바로 붙여넣을 수 있는 익명 문구 2종(표준 간결형, 상세 확인형)을 작성할 것. 실명·학교명·진단명 등 개인정보는 절대 넣지 말 것.
3. 교감·복무담당자 결재 전 점검해야 할 최종 체크리스트와 유의사항을 정리할 것.`;

  const interaction = await ai.interactions.create({
    model: GEMINI_MODEL,
    input: prompt,
    tools: [{ type: "code_execution" }],
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: stage2AuditJsonSchema,
    },
    generation_config: {
      thinking_level: "medium",
    },
  });

  const rawJson = parseJsonResponseSafely<unknown>(interaction.output_text);
  return stage2AuditZodSchema.parse(rawJson);
}

/**
 * 전체 2단계 분리 파이프라인 오케스트레이터
 * - PDF 서고가 있으면 Stage 1(file_search 단독) → Stage 2(code_execution 단독)
 * - PDF 서고가 아직 없으면 Stage 1은 미색인 안내로 건너뛰고 Stage 2(code_execution 검산 + 나이스 상신 문구)만 실행 가능
 */
export async function runLeaveAuditPipeline(params: {
  apiKey: string;
  manualStoreName?: string | null;
  hasMultipleScopes?: boolean;
  localResult: LeaveCalcResult;
  customQuestion?: string;
  onProgress?: (progress: AuditPipelineProgress) => void;
}): Promise<CombinedAiAuditResult> {
  const {
    apiKey,
    manualStoreName,
    hasMultipleScopes,
    localResult,
    customQuestion,
    onProgress,
  } = params;

  let stage1: Stage1ManualResult;

  if (manualStoreName) {
    onProgress?.({
      stage: "stage1_file_search",
      message: hasMultipleScopes
        ? "Stage 1: 교육부 표준·시도교육청 다중 PDF에서 근거 조항과 특례 차이를 비교 검색 중..."
        : "Stage 1: 복무업무 처리요령 PDF에서 근거 조항·예외 규정을 검색 중...",
    });
    stage1 = await runStage1ManualSearch({
      apiKey,
      manualStoreName,
      localResult,
      customQuestion,
      hasMultipleScopes,
    });
  } else {
    stage1 = {
      foundInManual: false,
      manualSummary:
        "복무업무 처리요령 PDF가 아직 서고에 색인되지 않아 원문 조항 검색(Stage 1)을 생략하고, 법령 기본 기준과 코드 실행 교차 검산(Stage 2)만 수행했습니다. 상단 서고에서 교육부·시도교육청 복무요령 PDF를 1회 색인하면 원문 페이지 출처(file_citation)를 함께 확인할 수 있습니다.",
      concurrentRuleStatus: "unverified",
      concurrentRuleReason: "PDF 미색인 상태이므로 소속 교육청 복무요령 원문 확인이 필요합니다.",
      excerpts: [],
      manualRequiredDocuments: localResult.requiredDocuments,
      fileCitations: [],
    };
  }

  onProgress?.({
    stage: "stage2_code_execution",
    message: "Stage 2: Python 코드 실행으로 일수·종료일 교차 검산 및 나이스 사유 문구 생성 중...",
  });

  const stage2 = await runStage2CrossCheckAndDraft({
    apiKey,
    localResult,
    stage1,
    customQuestion,
  });

  onProgress?.({
    stage: "done",
    message: "근거 조항 확인 및 교차 검산이 완료되었습니다.",
  });

  return {
    stage1,
    stage2,
    generatedAt: new Date().toISOString(),
    modelUsed: GEMINI_MODEL,
  };
}
