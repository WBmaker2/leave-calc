export type LeaveCategory =
  | "annual"
  | "family_event"
  | "maternity"
  | "childcare_maternal_time"
  | "sick_official";

export type FamilyEventCode =
  | "self_marriage"
  | "child_marriage"
  | "spouse_birth"
  | "spouse_or_parents_death"
  | "grandparents_death"
  | "child_death"
  | "sibling_death"
  | "adoption";

export type MaternityType = "single" | "multiple" | "premature";

export type TimeLeaveSubtype = "childcare" | "maternal_protection";

export type SickOfficialSubtype = "general_sick" | "official_sick" | "official_leave";

export interface CustomRuleSettings {
  /** 시도교육청 기준명 (예: 교육부 표준 / 서울 / 경기) */
  regionName: string;
  /** 배우자 출산 휴가 일수 (기본 20일, 개정 전 10일 등 커스텀 가능) */
  spouseBirthDays: number;
  /** 일반병가 진단서 필수 누계 기준일 (기본 6일 초과) */
  sickCertificateThresholdDays: number;
  /** 병가 공휴일 산입 연속 일수 기준 (기본 30일 이상) */
  sickHolidayIncludeThresholdDays: number;
  /** 추가 학교 휴업일/개교기념일 (YYYY-MM-DD 배열) */
  extraHolidays: string[];
}

export interface AnnualLeaveInput {
  /** 재직기간 구간 키 */
  serviceBracketId: string;
  /** 당해 연도 휴직(또는 미근무) 월수 (0~12) */
  leaveOfAbsenceMonths: number;
  /** 기사용 연가 일수 */
  usedDaysThisYear: number;
  /** 신청 시작일 (YYYY-MM-DD) */
  startDate: string;
  /** 신청 일수 (근무일 기준) */
  requestedDays: number;
  /** 반일(조퇴/지각) 여부 참고 */
  isHalfDay?: boolean;
}

export interface FamilyEventInput {
  eventCode: FamilyEventCode;
  /** 사유 발생일 또는 휴가 개시일 (YYYY-MM-DD) */
  startDate: string;
  /** 원격지 왕복 가산일수 (0~2일) */
  remoteExtraDays: number;
  /** 커스텀 일수 오버라이드 (선택) */
  customDaysOverride?: number;
}

export interface MaternityLeaveInput {
  maternityType: MaternityType;
  /** 휴가 시작일 (YYYY-MM-DD) */
  startDate: string;
  /** 출산 예정일 (YYYY-MM-DD) */
  expectedDeliveryDate: string;
}

export interface ChildcareMaternalTimeInput {
  subtype: TimeLeaveSubtype;
  /** 적용 시작일 (YYYY-MM-DD) */
  startDate: string;
  /** 시뮬레이션 기간 (근무일 수) */
  requestedDays: number;
  /** 1일 사용 시간 (1 또는 2시간) */
  dailyHours: number;
  /** 사용 형태 */
  usagePattern: "late_arrival" | "early_leave" | "outing";
  /** 자녀 출생 연월 (YYYY-MM, 육아시간용) */
  childBirthYearMonth?: string;
  /** 기사용 육아시간 월수 (0~36) */
  usedChildcareMonths?: number;
  /** 임신 주수 (모성보호시간용) */
  pregnancyWeeks?: number;
  /** 병행 질의 여부 (초과근무/출장/조퇴 등) */
  concurrentCheck?: "none" | "overtime" | "local_trip" | "annual_half_day";
}

export interface SickOfficialInput {
  subtype: SickOfficialSubtype;
  /** 시작일 (YYYY-MM-DD) */
  startDate: string;
  /** 신청 일수 */
  requestedDays: number;
  /** 올해 기사용 병가 누계일 (일반병가용) */
  usedSickDaysThisYear: number;
  /** 공가 사유 (공가용) */
  officialLeaveReason?: string;
}

export interface LeaveSimulationInput {
  category: LeaveCategory;
  annual: AnnualLeaveInput;
  familyEvent: FamilyEventInput;
  maternity: MaternityLeaveInput;
  childcareTime: ChildcareMaternalTimeInput;
  sickOfficial: SickOfficialInput;
  /** 사용자 추가 질의 (익명 상황만 입력) */
  customQuestion?: string;
}

export type CalendarDayKind =
  | "leave_applied"
  | "holiday_excluded"
  | "weekend_excluded"
  | "holiday_included"
  | "weekend_included"
  | "delivery_date"
  | "return_date";

export interface CalendarMarkedDay {
  date: string; // YYYY-MM-DD
  kind: CalendarDayKind;
  label?: string;
}

export interface CalcWarning {
  level: "info" | "warning" | "critical";
  title: string;
  detail: string;
}

export interface CalcMetric {
  label: string;
  value: string;
  emphasis?: "primary" | "warning" | "danger" | "neutral";
  hint?: string;
}

export interface LeaveCalcResult {
  category: LeaveCategory;
  categoryLabel: string;
  subtypeLabel: string;
  startDate: string;
  endDate: string;
  returnToWorkDate: string;
  /** 법정 부여 또는 적용 일수 */
  appliedDays: number;
  /** 달력상 총 경과 일수 */
  calendarSpanDays: number;
  /** 토·공휴일 포함 여부 설명 */
  holidayRuleMode: "excluded" | "included" | "conditional_included";
  holidayRuleLabel: string;
  /** 기간 중 건너뛴 또는 포함된 공휴일·주말 요약 */
  holidaysInRange: Array<{ date: string; name: string; counted: boolean }>;
  weekendDaysCount: number;
  /** 핵심 수치 카드용 */
  metrics: CalcMetric[];
  /** 산정 공식/근거 단계 */
  formulaBreakdown: string[];
  /** 주의·필수 알림 (진단서 필수, 출산 후 45일 미달 등) */
  warnings: CalcWarning[];
  /** 기본 필수 증빙 체크리스트 */
  requiredDocuments: string[];
  /** 오프라인 즉시 복사 가능한 나이스 상신 사유 2종 */
  offlineNeisDrafts: Array<{ label: string; text: string }>;
  /** 미니 달력 렌더링용 마킹 데이터 */
  markedDays: CalendarMarkedDay[];
  /** AI 파이프라인 전달용 Zero-PII 익명 요약 */
  anonymousScenarioSummary: string;
  /** 진단서 필수 여부 (병가 특화) */
  requiresMedicalCertificate?: boolean;
  /** 출산 후 확보일수 (출산휴가 특화) */
  postDeliveryDays?: number;
  /** 비례 산정 부여 연가 (연가 특화) */
  entitledAnnualDays?: number;
  /** 잔여 연가 (연가 특화) */
  remainingAnnualDays?: number;
}

/** Gemini File Search Store 메타데이터 */
export interface ManualVaultRecord {
  storeName: string; // e.g., fileSearchStores/xxx
  displayName: string;
  regionTag: string;
  files: Array<{
    id: string;
    fileName: string;
    sizeBytes: number;
    uploadedAt: string;
    documentName?: string;
  }>;
  updatedAt: string;
}

/** Stage 1 (file_search 단독) 응답 구조 */
export interface ManualCitationExcerpt {
  articleOrPage: string;
  heading: string;
  quote: string;
  relevanceNote: string;
}

export interface FileSearchAnnotationCitation {
  fileName: string;
  pageNumber?: number;
  sourceExcerpt?: string;
  documentUri?: string;
}

export interface Stage1ManualResult {
  foundInManual: boolean;
  manualSummary: string;
  concurrentRuleStatus: "allowed" | "restricted" | "prohibited" | "not_applicable" | "unverified";
  concurrentRuleReason: string;
  excerpts: ManualCitationExcerpt[];
  manualRequiredDocuments: string[];
  fileCitations: FileSearchAnnotationCitation[];
  rawText?: string;
}

/** Stage 2 (code_execution 단독) 응답 구조 */
export interface Stage2AuditResult {
  verificationStatus: "matched" | "needs_review" | "adjusted";
  crossCheckSummary: string;
  computedDaysVerified: number;
  computedEndDateVerified: string;
  codeExecutionSummary: string;
  neisDrafts: Array<{
    style: string;
    reasonText: string;
  }>;
  finalChecklist: Array<{
    item: string;
    required: boolean;
    note: string;
  }>;
  cautionNotes: string[];
}

export interface CombinedAiAuditResult {
  stage1: Stage1ManualResult;
  stage2: Stage2AuditResult;
  generatedAt: string;
  modelUsed: string;
}
