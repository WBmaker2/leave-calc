import type {
  ContractTeacherProfile,
  CustomRuleSettings,
} from "../../types/leaveCalc";

export interface ContractTeacherEntitlement {
  annualDays: number;
  annualFormulaText: string;
  paidSickLimitDays: number;
  sickRuleText: string;
  notes: string[];
}

/**
 * 기간제교사(계약제 교원) 계약기간 기반 복무 한도 계산기
 * - 1년 미만 계약: 1개월 개근 시 1일(최대 11일, 계약개월-1 또는 월할 기준 참고)
 * - 1년 계약(또는 1년 이상 계속근로): 기본 15일 (시도교육청 지침 커스텀 가능)
 * - 유급병가: 시도교육청 계약제교원 운영지침 일반 표준(1년 60일, 6개월 이상 30일, 3개월 이상 15일, 3개월 미만 7일 — 커스텀 수정 가능)
 */
export function calculateContractTeacherEntitlement(
  profile: ContractTeacherProfile,
  settings: CustomRuleSettings
): ContractTeacherEntitlement {
  const months = Math.max(1, Math.min(12, Math.floor(profile.contractMonths || 1)));
  const fullYearAnnual = settings.contractFullYearAnnualDays ?? 15;

  let annualDays: number;
  let annualFormulaText: string;

  if (profile.isContinuousOneYearOrMore || months >= 12) {
    annualDays = fullYearAnnual;
    annualFormulaText = `1년 계약/계속근로 기준 기본 연차 ${annualDays}일 (시도 계약제교원 지침 기준)`;
  } else {
    // 1년 미만 계약: 1개월 개근 시 1일 발생 (최대 11일)
    annualDays = Math.min(11, Math.max(1, months));
    annualFormulaText = `1년 미만(${months}개월) 계약: 1개월 개근 시 1일 발생 기준 최대 ${annualDays}일`;
  }

  let paidSickLimitDays: number;
  let sickRuleText: string;
  if (
    typeof profile.customPaidSickLimitDays === "number" &&
    profile.customPaidSickLimitDays > 0
  ) {
    paidSickLimitDays = profile.customPaidSickLimitDays;
    sickRuleText = `사용자 지정 시도 지침 유급병가 한도 ${paidSickLimitDays}일`;
  } else if (months >= 12 || profile.isContinuousOneYearOrMore) {
    paidSickLimitDays = 60;
    sickRuleText = "1년 계약 기준 유급병가 연 60일 (시도별 30~60일 차이 가능)";
  } else if (months >= 6) {
    paidSickLimitDays = 30;
    sickRuleText = `${months}개월 계약 기준 유급병가 약 30일 (계약기간 비례 적용)`;
  } else if (months >= 3) {
    paidSickLimitDays = 15;
    sickRuleText = `${months}개월 계약 기준 유급병가 약 15일 (시도 지침 확인 필요)`;
  } else {
    paidSickLimitDays = 7;
    sickRuleText = `${months}개월 단기 계약 기준 유급병가 약 7일 (시도 지침 확인 필요)`;
  }

  return {
    annualDays,
    annualFormulaText,
    paidSickLimitDays,
    sickRuleText,
    notes: [
      "기간제교사의 연차·유급병가·육아시간 세부 기준은 17개 시도교육청 「계약제교원 운영 지침」마다 상이할 수 있습니다.",
      "일반병가 연 누계 6일 초과 시 의사 진단서 제출 의무는 정규 교원과 동일하게 적용됩니다.",
      "경조사·출산전후휴가·공가 등은 관계 법령 및 교육청 지침에 따라 정규 교원에 준하여 보장됩니다.",
    ],
  };
}
