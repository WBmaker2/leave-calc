import { z } from "zod";

/**
 * Stage 1: file_search 단독 호출용 JSON Schema (Gemini Interactions API response_format)
 * - 복무업무 처리요령 PDF(교육부 표준 / 시도교육청 / 학교 규정)에서 원문 조항, 병행 가능 여부, 지역 특례 차이, 필수 증빙 추출
 */
export const stage1ManualCitationJsonSchema = {
  type: "object",
  properties: {
    foundInManual: {
      type: "boolean",
      description: "업로드된 교원 복무업무 처리요령 PDF에서 직접 근거 조항을 찾았는지 여부",
    },
    manualSummary: {
      type: "string",
      description: "복무요령 원문 기준 핵심 적용 판정 요약 (근거가 없으면 문서 내 미확인임을 명시)",
    },
    concurrentRuleStatus: {
      type: "string",
      enum: ["allowed", "restricted", "prohibited", "not_applicable", "unverified"],
      description: "타 복무·초과근무·출장 등과의 병행 가능 여부 판정",
    },
    concurrentRuleReason: {
      type: "string",
      description: "병행 가능/제한/불가 판단의 원문 근거 설명",
    },
    regionalDiffNote: {
      type: "string",
      description:
        "교육부 표준 복무요령과 시도교육청/학교 규정이 함께 색인된 경우 차이점·특례 요약 (단일 문서이면 빈 문자열)",
    },
    excerpts: {
      type: "array",
      description: "PDF에서 직접 발췌한 근거 조항 목록 (추측 금지)",
      items: {
        type: "object",
        properties: {
          articleOrPage: {
            type: "string",
            description: "조항 번호 또는 PDF 페이지/절 제목 (예: 제15조, p.42 육아시간)",
          },
          heading: {
            type: "string",
            description: "항목 제목",
          },
          quote: {
            type: "string",
            description: "복무요령 PDF 원문 발췌 문장",
          },
          relevanceNote: {
            type: "string",
            description: "현재 질의 상황에 적용되는 해석 포인트",
          },
          sourceScope: {
            type: "string",
            description: "출처 문서 구분 (예: 교육부 표준, 시도교육청 지침, 학교 규정)",
          },
        },
        required: ["articleOrPage", "heading", "quote", "relevanceNote"],
      },
    },
    manualRequiredDocuments: {
      type: "array",
      items: { type: "string" },
      description: "복무요령에 명시된 필수 증빙 서류 목록",
    },
  },
  required: [
    "foundInManual",
    "manualSummary",
    "concurrentRuleStatus",
    "concurrentRuleReason",
    "excerpts",
    "manualRequiredDocuments",
  ],
} as const;

export const stage1ManualZodSchema = z.object({
  foundInManual: z.boolean(),
  manualSummary: z.string(),
  concurrentRuleStatus: z.enum([
    "allowed",
    "restricted",
    "prohibited",
    "not_applicable",
    "unverified",
  ]),
  concurrentRuleReason: z.string(),
  regionalDiffNote: z.string().optional().default(""),
  excerpts: z
    .array(
      z.object({
        articleOrPage: z.string(),
        heading: z.string(),
        quote: z.string(),
        relevanceNote: z.string(),
        sourceScope: z.string().optional(),
      })
    )
    .default([]),
  manualRequiredDocuments: z.array(z.string()).default([]),
});

/**
 * Stage 2: code_execution 단독 호출용 JSON Schema
 */
export const stage2AuditJsonSchema = {
  type: "object",
  properties: {
    verificationStatus: {
      type: "string",
      enum: ["matched", "needs_review", "adjusted"],
      description: "로컬 계산 결과와 코드 실행 검산 결과의 일치 여부",
    },
    crossCheckSummary: {
      type: "string",
      description: "Python 코드 실행을 통한 일수·종료일·공휴일 제외/포함 교차 검산 결과 요약",
    },
    computedDaysVerified: {
      type: "number",
      description: "코드 실행으로 재검산한 최종 적용 일수",
    },
    computedEndDateVerified: {
      type: "string",
      description: "코드 실행으로 재검산한 종료일 (YYYY-MM-DD)",
    },
    codeExecutionSummary: {
      type: "string",
      description: "실행한 검산 수식 및 날짜 계산 요약",
    },
    neisDrafts: {
      type: "array",
      description: "나이스(NEIS) 복무 상신 사유 문구 2종 (간결형 / 상세형, 실명·학교명 등 개인정보 제외)",
      items: {
        type: "object",
        properties: {
          style: {
            type: "string",
            description: "문구 유형 (예: 표준 간결형, 상세 확인형)",
          },
          reasonText: {
            type: "string",
            description: "나이스 복무 신청 사유란에 바로 붙여넣을 문구",
          },
        },
        required: ["style", "reasonText"],
      },
    },
    finalChecklist: {
      type: "array",
      description: "상신 전 최종 증빙·결재 확인 체크리스트",
      items: {
        type: "object",
        properties: {
          item: { type: "string" },
          required: { type: "boolean" },
          note: { type: "string" },
        },
        required: ["item", "required", "note"],
      },
    },
    cautionNotes: {
      type: "array",
      items: { type: "string" },
      description: "교감·복무담당자 확인 시 반드시 점검해야 할 유의사항",
    },
  },
  required: [
    "verificationStatus",
    "crossCheckSummary",
    "computedDaysVerified",
    "computedEndDateVerified",
    "codeExecutionSummary",
    "neisDrafts",
    "finalChecklist",
    "cautionNotes",
  ],
} as const;

export const stage2AuditZodSchema = z.object({
  verificationStatus: z.enum(["matched", "needs_review", "adjusted"]),
  crossCheckSummary: z.string(),
  computedDaysVerified: z.number(),
  computedEndDateVerified: z.string(),
  codeExecutionSummary: z.string(),
  neisDrafts: z
    .array(
      z.object({
        style: z.string(),
        reasonText: z.string(),
      })
    )
    .min(1),
  finalChecklist: z
    .array(
      z.object({
        item: z.string(),
        required: z.boolean(),
        note: z.string(),
      })
    )
    .default([]),
  cautionNotes: z.array(z.string()).default([]),
});
