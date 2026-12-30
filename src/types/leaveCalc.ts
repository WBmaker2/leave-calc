export type TeacherEmploymentType = "regular" | "contract";

export type LeaveCategory =
  | "annual"
  | "family_event"
  | "maternity"
  | "childcare_maternal_time"
  | "sick_official"
  | "family_care"
  | "special_maternal"
  | "article41_training"
  | "long_service";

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

export type SpecialMaternalSubtype =
  | "prenatal_checkup"
  | "infertility"
  | "miscarriage";

export type InfertilityMethod =
  | "artificial_insemination"
  | "ivf_fresh"
  | "ivf_frozen";

export type LongServiceBracket = "10y_to_20y" | "over_20y";

export type ManualDocumentScope = "moe" | "regional" | "school";

export interface CustomRuleSettings {
  /** 시도교육청 기준명 (예: 교육부 표준 / 서울 / 경기) */
  regionName: string;
  /** 배우자 출산 휴가 일수 (기본 20일, 다태아 25일, 개정 전 10일 등 커스텀 가능) */
  spouseBirthDays: number;
  /** 일반병가 진단서 필수 누계 기준일 (기본 6일 초과) */
  sickCertificateThresholdDays: number;
  /** 병가 공휴일 산입 연속 일수 기준 (기본 30일 이상) */
  sickHolidayIncludeThresholdDays: number;
  /** 기간제교사 1년 계약 기본 연차 일수 (근로기준법/시도 지침 기본 15일, 커스텀 가능) */
  contractFullYearAnnualDays?: number;
  /** 추가 학교 휴업일/개교기념일 (YYYY-MM-DD 배열) */
  extraHolidays: string[];
  /** 추가 휴업일 메모(date -> label) */
  extraHolidayLabels?: Record<string, string>;
}

export interface ContractTeacherProfile {
  /** 계약 개월 수 (1~12) */
  contractMonths: number;
  /** 1년 이상 계속근로(재계약 포함) 여부 */
  isContinuousOneYearOrMore: boolean;
  /** 시도 지침 유급병가 한도 커스텀 (미지정 시 계약개월 기반 자동 산출) */
  customPaidSickLimitDays?: number;
}

export interface AnnualLeaveInput {
  /** 재직기간 구간 키 */
  serviceBracketId: string;
  /** 당해 연도 휴직(또는 미근무) 월수 (0~12) */
  leaveOfAbsenceMonths: number;
  /** 육아휴직·출산전후휴가·공무상질병휴직 등 법령상 근무기간 산입 특례 적용 여부 */
  exemptAbsenceApplied?: boolean;
  /** 방학(휴업일) 중 연가 여부 (교원 수업일 연가 사유 안내용) */
  isSchoolVacation?: boolean;
  /** 전년도 저축 연가 이월 일수 */
  savedCarryoverDays?: number;
  /** 다음 연도 연가 당겨쓰기 검토 일수 */
  advanceBorrowDays?: number;
  /** 기사용 연가 일수 */
  usedDaysThisYear: number;
  /** 신청 시작일 (YYYY-MM-DD) */
  startDate: string;
  /** 신청 일수 (근무일 기준) */
  requestedDays: number;
}

export interface SpouseBirthSplitSegment {
  id: string;
  startDate: string;
  days: number;
}

export interface FamilyEventInput {
  eventCode: FamilyEventCode;
  /** 사유 발생일 또는 휴가 개시일 (YYYY-MM-DD) */
  startDate: string;
  /** 원격지 왕복 가산일수 (0~2일) */
  remoteExtraDays: number;
  /** 커스텀 일수 오버라이드 (선택) */
  customDaysOverride?: number;
  /** 배우자 출산 120일 내 최대 3회 분할 사용 모드 */
  spouseBirthSplitMode?: boolean;
  /** 배우자 출산일 (120일 기한 기준) */
  spouseBirthDeliveryDate?: string;
  /** 분할 구간 목록 (최대 3회) */
  spouseBirthSplits?: SpouseBirthSplitSegment[];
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

export interface FamilyCareInput {
  startDate: string;
  requestedDays: number;
  usedPaidDaysThisYear: number;
  usedTotalDaysThisYear: number;
  /** 미성년/취학 자녀 수 (2명 이상이면 유급 +1일 = 3일) */
  childrenCount: number;
  /** 한부모 또는 장애아동 해당 여부 (유급 3일) */
  isSingleParentOrDisabledChild: boolean;
  /** 돌봄 사유 */
  careReason: "child_school_event" | "child_medical_care" | "family_care";
}

export interface SpecialMaternalInput {
  subtype: SpecialMaternalSubtype;
  startDate: string;
  /** 임신검진휴가 신청일수 (총 10일 한도) */
  requestedDays: number;
  /** 임신검진휴가 기사용 일수 */
  usedPrenatalCheckupDays: number;
  /** 난임치료시술 방식 */
  infertilityMethod: InfertilityMethod;
  /** 유산·사산 임신 주수 */
  miscarriageWeeks: number;
}

export interface Article41TrainingInput {
  startDate: string;
  requestedDays: number;
  /** 방학/휴업일 기간 해당 여부 */
  isVacationPeriod: boolean;
  /** 연수 유형 */
  trainingType: "self_research" | "institution_training" | "graduate_study";
  /** 국외 연수 여부 */
  isOverseas: boolean;
}

export interface LongServiceInput {
  /** 재직연수 구간 (10년 이상 20년 미만 5일 / 20년 이상 7일) */
  bracket: LongServiceBracket;
  /** 해당 구간에서 기사용한 장기재직휴가 일수 */
  usedDaysInBracket: number;
  /** 시작일 */
  startDate: string;
  /** 금회 신청 일수 */
  requestedDays: number;
}

export interface LeaveSimulationInput {
  /** 교원 신분: 정규 교원 / 기간제교사(계약제) */
  employmentType: TeacherEmploymentType;
  contractProfile: ContractTeacherProfile;
  category: LeaveCategory;
  annual: AnnualLeaveInput;
  familyEvent: FamilyEventInput;
  maternity: MaternityLeaveInput;
  childcareTime: ChildcareMaternalTimeInput;
  sickOfficial: SickOfficialInput;
  familyCare: FamilyCareInput;
  specialMaternal: SpecialMaternalInput;
  article41: Article41TrainingInput;
  longService: LongServiceInput;
  /** 사용자 추가 질의 (익명 상황만 입력) */
  customQuestion?: string;
}

export interface ClassCoverageEntry {
  id: string;
  date: string;
  period: string;
  classCode: string;
  method: "self_makeup" | "colleague_swap" | "substitute_teacher" | "self_study";
  planNote: string;
}

export interface YearSplitSegment {
  year: number;
  startDate: string;
  endDate: string;
  appliedDays: number;
}

export interface PayImpactGuide {
  payStatus: "전액 유급" | "부분 유급/혼합" | "무급(일할 감액)" | "기관별·지침 확인";
  mealAllowanceImpact: string;
  performanceBonusNote: string;
  keyNotes: string[];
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
  date: string;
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
  employmentType?: TeacherEmploymentType;
  categoryLabel: string;
  subtypeLabel: string;
  startDate: string;
  endDate: string;
  returnToWorkDate: string;
  appliedDays: number;
  calendarSpanDays: number;
  holidayRuleMode: "excluded" | "included" | "conditional_included";
  holidayRuleLabel: string;
  holidaysInRange: Array<{ date: string; name: string; counted: boolean }>;
  weekendDaysCount: number;
  metrics: CalcMetric[];
  formulaBreakdown: string[];
  warnings: CalcWarning[];
  requiredDocuments: string[];
  offlineNeisDrafts: Array<{ label: string; text: string }>;
  markedDays: CalendarMarkedDay[];
  anonymousScenarioSummary: string;
  /** 연도 경계(12월~1월) 자동 분할 결과 */
  yearSplitBreakdown?: YearSplitSegment[];
  /** 보수·수당 영향 참고 가이드 */
  payImpactGuide?: PayImpactGuide;
  requiresMedicalCertificate?: boolean;
  postDeliveryDays?: number;
  entitledAnnualDays?: number;
  remainingAnnualDays?: number;
  paidFamilyCareDays?: number;
  unpaidFamilyCareDays?: number;
}

export interface ManualVaultFileItem {
  id: string;
  fileName: string;
  sizeBytes: number;
  uploadedAt: string;
  scope: ManualDocumentScope;
  documentName?: string;
}

export interface ManualVaultRecord {
  storeName: string;
  displayName: string;
  regionTag: string;
  files: ManualVaultFileItem[];
  updatedAt: string;
}

export interface ManualCitationExcerpt {
  articleOrPage: string;
  heading: string;
  quote: string;
  relevanceNote: string;
  sourceScope?: string;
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
  regionalDiffNote?: string;
  excerpts: ManualCitationExcerpt[];
  manualRequiredDocuments: string[];
  fileCitations: FileSearchAnnotationCitation[];
  rawText?: string;
}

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

export interface AuditHistoryEntry {
  id: string;
  savedAt: string;
  regionName: string;
  input: LeaveSimulationInput;
  calcResult: LeaveCalcResult;
  aiAudit?: CombinedAiAuditResult | null;
  classCoverages?: ClassCoverageEntry[];
}

/** 연간 개인 복무 장부 항목 (Zero-PII 로컬 누적) */
export interface AnnualLedgerRecord {
  id: string;
  year: number;
  category: LeaveCategory;
  categoryLabel: string;
  subtypeLabel: string;
  startDate: string;
  endDate: string;
  appliedDays: number;
  paidDays?: number;
  unpaidDays?: number;
  note?: string;
  recordedAt: string;
}

/** 복무요령 PDF 다중 턴 Q&A 메시지 */
export interface ManualQaMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  citations?: FileSearchAnnotationCitation[];
  createdAt: string;
}
