import type {
  CustomRuleSettings,
  FamilyEventCode,
  InfertilityMethod,
  LeaveCategory,
  LongServiceBracket,
  MaternityType,
} from "../types/leaveCalc";

export const DEFAULT_CUSTOM_RULE_SETTINGS: CustomRuleSettings = {
  regionName: "교육부 교원 복무업무 처리요령 표준",
  spouseBirthDays: 20, // 2025.2 국가공무원 복무규정 개정 반영 (10일 → 20일, 다태아 25일 조정 가능)
  sickCertificateThresholdDays: 6, // 연 누계 6일 초과 시 의사 진단서 필수
  sickHolidayIncludeThresholdDays: 30, // 30일 이상 계속 사용 시 공휴일·토요일 산입
  extraHolidays: [],
  extraHolidayLabels: {},
};

export interface RegionalRulePreset {
  id: string;
  label: string;
  settings: Omit<CustomRuleSettings, "extraHolidays" | "extraHolidayLabels">;
  note: string;
}

/**
 * 교육부 표준 및 주요 시도교육청 복무 기준 프로필 프리셋
 */
export const REGIONAL_RULE_PRESETS: RegionalRulePreset[] = [
  {
    id: "moe_standard",
    label: "교육부 표준 (2025~2026 개정)",
    settings: {
      regionName: "교육부 교원 복무업무 처리요령 표준",
      spouseBirthDays: 20,
      sickCertificateThresholdDays: 6,
      sickHolidayIncludeThresholdDays: 30,
    },
    note: "배우자 출산 20일(단태아), 병가 6일 초과 진단서, 30일 이상 공휴일 산입",
  },
  {
    id: "moe_multiple_spouse",
    label: "교육부 표준 (배우자 다태아 출산 25일)",
    settings: {
      regionName: "교육부 표준 · 배우자 다태아 출산 적용",
      spouseBirthDays: 25,
      sickCertificateThresholdDays: 6,
      sickHolidayIncludeThresholdDays: 30,
    },
    note: "2025 개정 다태아 배우자 출산휴가 25일 반영",
  },
  {
    id: "seoul",
    label: "서울특별시교육청 기준",
    settings: {
      regionName: "서울특별시교육청 교원 복무 지침",
      spouseBirthDays: 20,
      sickCertificateThresholdDays: 6,
      sickHolidayIncludeThresholdDays: 30,
    },
    note: "서울시교육청 교원 복무업무 처리요령 기준",
  },
  {
    id: "gyeonggi",
    label: "경기도교육청 기준",
    settings: {
      regionName: "경기도교육청 교원 복무 지침",
      spouseBirthDays: 20,
      sickCertificateThresholdDays: 6,
      sickHolidayIncludeThresholdDays: 30,
    },
    note: "경기도교육청 교원 복무 지침(자율연수·41조 연수 세부 확인 권장)",
  },
  {
    id: "incheon",
    label: "인천광역시교육청 기준",
    settings: {
      regionName: "인천광역시교육청 교원 복무 지침",
      spouseBirthDays: 20,
      sickCertificateThresholdDays: 6,
      sickHolidayIncludeThresholdDays: 30,
    },
    note: "인천시교육청 교원 복무 지침 기준",
  },
  {
    id: "busan",
    label: "부산광역시교육청 기준",
    settings: {
      regionName: "부산광역시교육청 교원 복무 지침",
      spouseBirthDays: 20,
      sickCertificateThresholdDays: 6,
      sickHolidayIncludeThresholdDays: 30,
    },
    note: "부산시교육청 교원 복무 지침 기준",
  },
  {
    id: "gangwon",
    label: "강원특별자치도교육청 기준",
    settings: {
      regionName: "강원특별자치도교육청 교원 복무 지침",
      spouseBirthDays: 20,
      sickCertificateThresholdDays: 6,
      sickHolidayIncludeThresholdDays: 30,
    },
    note: "강원특별자치도교육청 복무 지침 (원격지 가산 활용 빈번)",
  },
];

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
    notes:
      "출산일로부터 120일 이내 최대 3회 분할 사용 가능 (2025년 개정 20일 / 다태아 25일, 분할 계산 모드 지원)",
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

export const INFERTILITY_METHOD_RULES: Record<
  InfertilityMethod,
  { label: string; days: number; note: string }
> = {
  artificial_insemination: {
    label: "인공수정 시술 (2일)",
    days: 2,
    note: "시술일 포함 2일 (2025 개정 확대 기준, 토·공휴일 제외)",
  },
  ivf_frozen: {
    label: "체외수정 — 동결배아 이식 (3일)",
    days: 3,
    note: "동결배아 이식 시술 시 3일 범위 (토·공휴일 제외)",
  },
  ivf_fresh: {
    label: "체외수정 — 신선배아 시술 (4일)",
    days: 4,
    note: "난자채취일·배아이식일 연계 최대 4일 (토·공휴일 제외)",
  },
};

export function getMiscarriageDaysByWeeks(weeks: number): {
  days: number;
  bracketLabel: string;
} {
  if (weeks <= 11) return { days: 5, bracketLabel: "임신 11주 이내 (5일)" };
  if (weeks <= 15) return { days: 10, bracketLabel: "임신 12~15주 (10일)" };
  if (weeks <= 21) return { days: 30, bracketLabel: "임신 16~21주 (30일)" };
  if (weeks <= 27) return { days: 60, bracketLabel: "임신 22~27주 (60일)" };
  return { days: 90, bracketLabel: "임신 28주 이상 (90일)" };
}

export const LONG_SERVICE_BRACKETS: Record<
  LongServiceBracket,
  { label: string; totalDays: number; note: string }
> = {
  "10y_to_20y": {
    label: "재직 10년 이상 20년 미만 (5일)",
    totalDays: 5,
    note: "2025.7 국가공무원 복무규정 신설 · 해당 구간 내 5일 (토·공휴일 제외)",
  },
  over_20y: {
    label: "재직 20년 이상 (7일)",
    totalDays: 7,
    note: "2025.7 국가공무원 복무규정 신설 · 20년 이상 구간 7일 (토·공휴일 제외)",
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
    shortLabel: "연가·비례",
    label: "연가 & 복직 비례 연가",
    holidayRuleBadge: "토·공휴일 제외",
    summary: "재직기간별 기본연가, 휴직 복직 월할 비례·특례 및 8시간=1일 환산",
  },
  {
    id: "family_event",
    shortLabel: "경조사",
    label: "경조사 특별휴가",
    holidayRuleBadge: "토·공휴일 제외",
    summary: "결혼·출산·사망 등 주말·공휴일 건너뜀 및 배우자 출산 3회 분할 계산",
  },
  {
    id: "maternity",
    shortLabel: "출산휴가",
    label: "출산전후휴가 (90/120일)",
    holidayRuleBadge: "역일 연속 산입",
    summary: "단태아 90일·다태아 120일·미숙아 100일 역일 및 출산 후 최소일 검증",
  },
  {
    id: "childcare_maternal_time",
    shortLabel: "육아·모성",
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
  {
    id: "family_care",
    shortLabel: "가족돌봄",
    label: "가족돌봄휴가 (유급·무급)",
    holidayRuleBadge: "토·공휴일 제외",
    summary: "연 10일 한도 내 자녀 수·한부모 기준 유급(2~3일)·무급 자동 구분",
  },
  {
    id: "special_maternal",
    shortLabel: "검진·난임·유산",
    label: "임신검진 / 난임시술 / 유산·사산휴가",
    holidayRuleBadge: "유형별 제외/역일",
    summary: "임신검진 10일, 난임시술(2~4일), 임신 주수별 유산·사산휴가(5~90일)",
  },
  {
    id: "article41_training",
    shortLabel: "41조 연수",
    label: "교육공무원법 제41조 연수",
    holidayRuleBadge: "방학·휴업일 대상",
    summary: "근무지 외 자율·기관연수 휴업일 적합성 및 계획·결과보고서 안내",
  },
  {
    id: "long_service",
    shortLabel: "장기재직",
    label: "장기재직휴가 (10년↑ 5일 · 20년↑ 7일)",
    holidayRuleBadge: "토·공휴일 제외",
    summary: "2025.7 신설 장기재직 특별휴가 재직구간별 잔여일수 및 종료일 산정",
  },
];
