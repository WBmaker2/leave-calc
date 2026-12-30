import type {
  CustomRuleSettings,
  FamilyEventCode,
  LeaveCategory,
  MaternityType,
} from "../types/leaveCalc";

export const DEFAULT_CUSTOM_RULE_SETTINGS: CustomRuleSettings = {
  regionName: "교육부 교원 복무업무 처리요령 표준",
  spouseBirthDays: 20, // 2025.2 국가공무원 복무규정 개정 반영 (10일 → 20일, 설정에서 조정 가능)
  sickCertificateThresholdDays: 6, // 연 누계 6일 초과 시 의사 진단서 필수
  sickHolidayIncludeThresholdDays: 30, // 30일 이상 계속 사용 시 공휴일·토요일 산입
  extraHolidays: [],
};

export interface ServiceBracket {
  id: string;
  label: string;
  baseDays: number;
  note: string;
}

/**
 * 국가공무원 복무규정 제15조 재직기간별 연가 일수표
 */
export const ANNUAL_LEAVE_SERVICE_BRACKETS: ServiceBracket[] = [
  { id: "under_1y", label: "1년 미만 (1개월 이상)", baseDays: 11, note: "임용 당해 연도 11일" },
  { id: "1y_to_2y", label: "1년 이상 2년 미만", baseDays: 12, note: "재직 2년차" },
  { id: "2y_to_3y", label: "2년 이상 3년 미만", baseDays: 14, note: "재직 3년차" },
  { id: "3y_to_4y", label: "3년 이상 4년 미만", baseDays: 15, note: "재직 4년차" },
  { id: "4y_to_5y", label: "4년 이상 5년 미만", baseDays: 17, note: "재직 5년차" },
  { id: "5y_to_6y", label: "5년 이상 6년 미만", baseDays: 20, note: "재직 6년차" },
  { id: "over_6y", label: "6년 이상", baseDays: 21, note: "최대 법정 기본연가 21일" },
];

export interface FamilyEventRule {
  code: FamilyEventCode;
  group: "결혼" | "출산" | "사망" | "입양";
  label: string;
  defaultDays: number;
  requiredDocs: string[];
  notes: string;
}

/**
 * 국가공무원 복무규정 별표 2 경조사별 휴가 일수표 (토·공휴일 제외)
 */
export const FAMILY_EVENT_RULES: Record<FamilyEventCode, FamilyEventRule> = {
  self_marriage: {
    code: "self_marriage",
    group: "결혼",
    label: "본인 결혼",
    defaultDays: 5,
    requiredDocs: ["청첩장 또는 혼인관계증명서(결혼식 일자 확인 가능 서류)"],
    notes: "결혼식 날로부터 30일 이내 범위에서 사용 가능 (토·공휴일 제외)",
  },
  child_marriage: {
    code: "child_marriage",
    group: "결혼",
    label: "자녀 결혼",
    defaultDays: 1,
    requiredDocs: ["청첩장 또는 가족관계증명서"],
    notes: "결혼식 당일 또는 전후 1일 사용 (토·공휴일 제외)",
  },
  spouse_birth: {
    code: "spouse_birth",
    group: "출산",
    label: "배우자 출산",
    defaultDays: 20,
    requiredDocs: ["출생증명서 또는 가족관계증명서(주민등록등본)"],
    notes: "출산일로부터 120일 이내 분할 사용 가능(최대 3회). 2025년 개정 20일 기준(다태아 25일, 시도별 기준 설정에서 조정 가능)",
  },
  spouse_or_parents_death: {
    code: "spouse_or_parents_death",
    group: "사망",
    label: "배우자·본인/배우자의 부모 사망",
    defaultDays: 5,
    requiredDocs: ["사망진단서(또는 부고장) 및 가족관계증명서"],
    notes: "사망일 또는 익일부터 연속 사용, 기간 중 토·일·공휴일은 산입 제외",
  },
  grandparents_death: {
    code: "grandparents_death",
    group: "사망",
    label: "본인/배우자의 조부모·외조부모 사망",
    defaultDays: 3,
    requiredDocs: ["사망진단서(또는 부고장) 및 가족관계 확인 서류"],
    notes: "토·일·공휴일 제외 3일 (원격지 이동 시 왕복 소요일수 2일 범위 내 가산 가능)",
  },
  child_death: {
    code: "child_death",
    group: "사망",
    label: "자녀 및 자녀의 배우자 사망",
    defaultDays: 5,
    requiredDocs: ["사망진단서 및 가족관계증명서"],
    notes: "토·일·공휴일 제외 5일",
  },
  sibling_death: {
    code: "sibling_death",
    group: "사망",
    label: "본인/배우자의 형제·자매 사망",
    defaultDays: 1,
    requiredDocs: ["사망진단서(또는 부고장) 및 가족관계증명서"],
    notes: "토·일·공휴일 제외 1일",
  },
  adoption: {
    code: "adoption",
    group: "입양",
    label: "본인 입양",
    defaultDays: 20,
    requiredDocs: ["입양관계증명서"],
    notes: "「입양특례법」에 따른 입양 시 토·공휴일 제외 20일",
  },
};

export interface MaternityRule {
  type: MaternityType;
  label: string;
  totalDays: number;
  minPostDeliveryDays: number;
  description: string;
}

export const MATERNITY_RULES: Record<MaternityType, MaternityRule> = {
  single: {
    type: "single",
    label: "단태아 출산전후휴가 (90일)",
    totalDays: 90,
    minPostDeliveryDays: 45,
    description: "총 90일(역일 기준), 출산 후 최소 45일 이상 확보 필수",
  },
  multiple: {
    type: "multiple",
    label: "다태아 출산전후휴가 (120일)",
    totalDays: 120,
    minPostDeliveryDays: 60,
    description: "총 120일(역일 기준), 출산 후 최소 60일 이상 확보 필수",
  },
  premature: {
    type: "premature",
    label: "미숙아 출산전후휴가 (100일)",
    totalDays: 100,
    minPostDeliveryDays: 50,
    description: "2025년 개정 기준(임신 37주 미만·NICU 입원 등) 100일, 출산 후 50일 이상 확보",
  },
};

export const OFFICIAL_LEAVE_REASONS = [
  "국가건강검진 수검",
  "예비군·민방위 훈련 소집",
  "공직선거 투표 참여",
  "헌혈 참가",
  "감염병 예방접종 및 이상반응",
  "공무 관련 법원 출석(증인·참고인)",
];

export const LEAVE_CATEGORY_META: Array<{
  id: LeaveCategory;
  shortLabel: string;
  label: string;
  holidayRuleBadge: string;
  summary: string;
}> = [
  {
    id: "annual",
    shortLabel: "연가·비례산정",
    label: "연가 & 복직 비례 연가",
    holidayRuleBadge: "토·공휴일 제외",
    summary: "재직기간별 기본연가 및 휴직·복직 월할 비례 계산",
  },
  {
    id: "family_event",
    shortLabel: "경조사 휴가",
    label: "경조사 특별휴가",
    holidayRuleBadge: "토·공휴일 제외",
    summary: "결혼·출산·사망 등 주말·공휴일 건너뜀 종료일 산정",
  },
  {
    id: "maternity",
    shortLabel: "출산전후휴가",
    label: "출산전후휴가 (90/120일)",
    holidayRuleBadge: "역일 연속 산입",
    summary: "단태아 90일·다태아 120일 역일 계산 및 출산 후 최소일 검증",
  },
  {
    id: "childcare_maternal_time",
    shortLabel: "육아·모성시간",
    label: "육아시간 / 모성보호시간",
    holidayRuleBadge: "근무일 1일 2시간",
    summary: "만 8세·초2 이하 36개월 육아시간 및 임신기 모성보호시간",
  },
  {
    id: "sick_official",
    shortLabel: "병가·공가",
    label: "일반병가 / 공무상병가 / 공가",
    holidayRuleBadge: "30일 이상 공휴일 포함",
    summary: "연 누계 6일 초과 의사 진단서 필수 판정 및 한도 점검",
  },
];
