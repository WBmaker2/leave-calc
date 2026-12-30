import {
  getHolidayName,
  isHolidayYearSupported,
  SUPPORTED_HOLIDAY_YEAR_MAX,
  SUPPORTED_HOLIDAY_YEAR_MIN,
} from "../../constants/koreanHolidays";
import {
  ANNUAL_LEAVE_SERVICE_BRACKETS,
  DEFAULT_CUSTOM_RULE_SETTINGS,
  FAMILY_EVENT_RULES,
  getMiscarriageDaysByWeeks,
  INFERTILITY_METHOD_RULES,
  LONG_SERVICE_BRACKETS,
  MATERNITY_RULES,
} from "../../constants/leaveRuleTables";
import type {
  AnnualLeaveInput,
  Article41TrainingInput,
  CalcMetric,
  CalcWarning,
  CalendarMarkedDay,
  ChildcareMaternalTimeInput,
  ContractTeacherProfile,
  CustomRuleSettings,
  FamilyCareInput,
  FamilyEventInput,
  LeaveCalcResult,
  LeaveSimulationInput,
  LongServiceInput,
  MaternityLeaveInput,
  SickOfficialInput,
  SpecialMaternalInput,
  TeacherEmploymentType,
  YearSplitSegment,
} from "../../types/leaveCalc";
import { calculateContractTeacherEntitlement } from "./contractTeacherRules";
import { buildPayImpactGuide } from "./payImpactAdvisor";

const DAY_NAMES_KO = ["일", "월", "화", "수", "목", "금", "토"] as const;

/** 타임존 오차 방지를 위해 YYYY-MM-DD를 UTC 자정 기준으로 파싱 */
export function parseIsoDate(dateStr: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) {
    throw new Error(`유효하지 않은 날짜 형식입니다: ${dateStr} (YYYY-MM-DD 필요)`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return new Date(Date.UTC(year, month - 1, day));
}

export function formatIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatKoreanDate(dateStr: string): string {
  const d = parseIsoDate(dateStr);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  const dow = DAY_NAMES_KO[d.getUTCDay()];
  return `${y}.${String(m).padStart(2, "0")}.${String(day).padStart(2, "0")}(${dow})`;
}

export function addDays(dateStr: string, offsetDays: number): string {
  const d = parseIsoDate(dateStr);
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return formatIsoDate(d);
}

export function diffCalendarDaysInclusive(startStr: string, endStr: string): number {
  const start = parseIsoDate(startStr);
  const end = parseIsoDate(endStr);
  const msPerDay = 86_400_000;
  return Math.round((end.getTime() - start.getTime()) / msPerDay) + 1;
}

export function isWeekend(dateStr: string): boolean {
  const dow = parseIsoDate(dateStr).getUTCDay();
  return dow === 0 || dow === 6;
}

export function isBusinessDay(dateStr: string, extraHolidays: string[] = []): boolean {
  return !isWeekend(dateStr) && getHolidayName(dateStr, extraHolidays) === null;
}

/** 주어진 날짜 다음의 첫 근무일 반환 */
export function nextBusinessDay(afterDateStr: string, extraHolidays: string[] = []): string {
  let cursor = addDays(afterDateStr, 1);
  while (!isBusinessDay(cursor, extraHolidays)) {
    cursor = addDays(cursor, 1);
  }
  return cursor;
}

interface BusinessSpanSummary {
  effectiveStartDate: string;
  endDate: string;
  returnToWorkDate: string;
  calendarSpanDays: number;
  weekendDaysCount: number;
  holidaysInRange: Array<{ date: string; name: string; counted: boolean }>;
  markedDays: CalendarMarkedDay[];
}

/**
 * 토·일·공휴일을 제외한 영업일 기준 N일 휴가 산정
 */
export function computeBusinessDaysSpan(
  startDate: string,
  businessDays: number,
  extraHolidays: string[] = [],
  extraLabels?: Record<string, string>
): BusinessSpanSummary {
  const safeDays = Math.max(1, Math.floor(businessDays));
  let cursor = startDate;
  let counted = 0;
  let firstAppliedDate = startDate;
  let lastAppliedDate = startDate;
  let weekendDaysCount = 0;
  const holidaysInRange: Array<{ date: string; name: string; counted: boolean }> = [];
  const markedDays: CalendarMarkedDay[] = [];

  while (counted < safeDays) {
    const rawHoliday = getHolidayName(cursor, extraHolidays);
    const holidayName =
      rawHoliday === "학교 지정 휴업일" && extraLabels?.[cursor]
        ? extraLabels[cursor]
        : rawHoliday;
    const weekend = isWeekend(cursor);

    if (holidayName) {
      holidaysInRange.push({ date: cursor, name: holidayName, counted: false });
      markedDays.push({ date: cursor, kind: "holiday_excluded", label: holidayName });
    } else if (weekend) {
      weekendDaysCount += 1;
      markedDays.push({
        date: cursor,
        kind: "weekend_excluded",
        label: parseIsoDate(cursor).getUTCDay() === 0 ? "일요일" : "토요일",
      });
    } else {
      if (counted === 0) firstAppliedDate = cursor;
      counted += 1;
      lastAppliedDate = cursor;
      markedDays.push({ date: cursor, kind: "leave_applied", label: `${counted}일차` });
    }

    if (counted < safeDays) {
      cursor = addDays(cursor, 1);
    }
  }

  const returnToWorkDate = nextBusinessDay(lastAppliedDate, extraHolidays);
  markedDays.push({ date: returnToWorkDate, kind: "return_date", label: "복귀 예정" });

  return {
    effectiveStartDate: firstAppliedDate,
    endDate: lastAppliedDate,
    returnToWorkDate,
    calendarSpanDays: diffCalendarDaysInclusive(startDate, lastAppliedDate),
    weekendDaysCount,
    holidaysInRange,
    markedDays,
  };
}

/**
 * 토·일·공휴일을 모두 포함하는 연속 역일 기준 N일 휴가 산정
 */
export function computeCalendarDaysSpan(
  startDate: string,
  calendarDays: number,
  extraHolidays: string[] = [],
  deliveryDate?: string,
  extraLabels?: Record<string, string>
): BusinessSpanSummary {
  const safeDays = Math.max(1, Math.floor(calendarDays));
  const endDate = addDays(startDate, safeDays - 1);
  let weekendDaysCount = 0;
  const holidaysInRange: Array<{ date: string; name: string; counted: boolean }> = [];
  const markedDays: CalendarMarkedDay[] = [];

  for (let i = 0; i < safeDays; i += 1) {
    const cur = addDays(startDate, i);
    const rawHoliday = getHolidayName(cur, extraHolidays);
    const holidayName =
      rawHoliday === "학교 지정 휴업일" && extraLabels?.[cur]
        ? extraLabels[cur]
        : rawHoliday;
    const weekend = isWeekend(cur);

    if (deliveryDate && cur === deliveryDate) {
      markedDays.push({ date: cur, kind: "delivery_date", label: "출산 예정일" });
    } else if (holidayName) {
      holidaysInRange.push({ date: cur, name: holidayName, counted: true });
      markedDays.push({ date: cur, kind: "holiday_included", label: `${holidayName}(산입)` });
    } else if (weekend) {
      weekendDaysCount += 1;
      markedDays.push({
        date: cur,
        kind: "weekend_included",
        label: `${i + 1}일차(주말 산입)`,
      });
    } else {
      markedDays.push({ date: cur, kind: "leave_applied", label: `${i + 1}일차` });
    }
  }

  const returnToWorkDate = nextBusinessDay(endDate, extraHolidays);
  markedDays.push({ date: returnToWorkDate, kind: "return_date", label: "복귀 예정" });

  return {
    effectiveStartDate: startDate,
    endDate,
    returnToWorkDate,
    calendarSpanDays: safeDays,
    weekendDaysCount,
    holidaysInRange,
    markedDays,
  };
}

/**
 * 1. 연가 & 휴직 복직 비례 연가 계산기
 * - 휴직/미근무 월수 비례식 + 육아휴직·출산전후휴가 등 법령상 근무기간 산입 특례 지원
 */
export function calculateAnnualLeave(
  input: AnnualLeaveInput,
  settings: CustomRuleSettings = DEFAULT_CUSTOM_RULE_SETTINGS,
  employmentType: TeacherEmploymentType = "regular",
  contractProfile?: ContractTeacherProfile
): LeaveCalcResult {
  const isContract = employmentType === "contract";
  const bracket =
    ANNUAL_LEAVE_SERVICE_BRACKETS.find((b) => b.id === input.serviceBracketId) ??
    ANNUAL_LEAVE_SERVICE_BRACKETS[ANNUAL_LEAVE_SERVICE_BRACKETS.length - 1];

  const clampedAbsenceMonths = Math.max(0, Math.min(12, input.leaveOfAbsenceMonths));
  const exemptApplied = !!input.exemptAbsenceApplied && clampedAbsenceMonths > 0;
  const effectiveAbsenceMonths = exemptApplied ? 0 : clampedAbsenceMonths;
  const activeMonths = 12 - effectiveAbsenceMonths;

  let baseEntitledDays: number;
  let entitlementExplanation: string;

  if (isContract && contractProfile) {
    const contractInfo = calculateContractTeacherEntitlement(contractProfile, settings);
    baseEntitledDays = contractInfo.annualDays;
    entitlementExplanation = contractInfo.annualFormulaText;
  } else {
    const rawProRated = (activeMonths / 12) * bracket.baseDays;
    baseEntitledDays = Math.round(rawProRated);
    entitlementExplanation = exemptApplied
      ? `법령상 산입 특례 적용: 휴직 ${clampedAbsenceMonths}개월 차감 면제 → ${baseEntitledDays}일`
      : clampedAbsenceMonths > 0
      ? `월할 비례 계산: (12 - ${clampedAbsenceMonths}) ÷ 12 × ${bracket.baseDays} = ${rawProRated.toFixed(2)}일 → 반올림 ${baseEntitledDays}일`
      : `휴직·미근무 기간 없음: 기본 연가 ${baseEntitledDays}일 전액 부여`;
  }

  const savedCarryover = isContract ? 0 : Math.max(0, input.savedCarryoverDays ?? 0);
  const advanceBorrow = isContract ? 0 : Math.max(0, input.advanceBorrowDays ?? 0);
  const entitledDays = baseEntitledDays + savedCarryover + advanceBorrow;
  const usedDays = Math.max(0, input.usedDaysThisYear);
  const requestedDays = Math.max(1, input.requestedDays);
  const remainingBefore = Math.max(0, entitledDays - usedDays);
  const remainingAfter = Number((entitledDays - usedDays - requestedDays).toFixed(2));

  const span = computeBusinessDaysSpan(
    input.startDate,
    requestedDays,
    settings.extraHolidays,
    settings.extraHolidayLabels
  );

  const warnings: CalcWarning[] = [];
  if (remainingAfter < 0) {
    warnings.push({
      level: "critical",
      title: `당해 연도 잔여 연가 ${Math.abs(remainingAfter)}일 초과`,
      detail: `사용 가능 연가(${entitledDays}일)에서 기사용(${usedDays}일)을 제외한 잔여 연가는 ${remainingBefore}일입니다. ${
        isContract
          ? "기간제교사는 계약기간 내 연차 한도를 초과할 수 없으므로 행정실·교무실과 확인하세요."
          : "초과분은 다음 연도 연가 당겨쓰기 가능 여부 또는 복무 조정 방안을 교감·복무담당자와 확인하세요."
      }`,
    });
  }
  if (isContract) {
    warnings.push({
      level: "info",
      title: `기간제교사(계약제 교원) 연차 기준 적용 (${baseEntitledDays}일)`,
      detail: `${entitlementExplanation}. 기간제교사 연차·미사용 수당은 소속 시도교육청 「계약제교원 운영 지침」에 따라 세부 차이가 있을 수 있습니다.`,
    });
  } else if (exemptApplied) {
    warnings.push({
      level: "info",
      title: "법령상 직무 종사 기간 산입 특례 적용 (비례 차감 면제)",
      detail: `출산전후휴가·공무상질병휴직·법령상 육아휴직 산입 특례 해당 시 휴직 ${clampedAbsenceMonths}개월을 미근무 기간에서 제외하여 기본 연가 ${bracket.baseDays}일 전액이 산정됩니다.`,
    });
  } else if (clampedAbsenceMonths > 0) {
    warnings.push({
      level: "info",
      title: "휴직·복직 비례 연가 산정 적용",
      detail: `${entitlementExplanation}.`,
    });
  }
  if (savedCarryover > 0 || advanceBorrow > 0) {
    warnings.push({
      level: "info",
      title: `저축 연가 이월(+${savedCarryover}일) · 당겨쓰기(+${advanceBorrow}일) 반영`,
      detail:
        "전년도 미사용 저축 연가(최대 10년 이월) 또는 다음 연도 연가 당겨쓰기 가능 일수는 나이스 개인 연가 현황에서 최종 확인하세요.",
    });
  }
  if (!input.isSchoolVacation) {
    warnings.push({
      level: "info",
      title: "수업일 중 교원 연가 사용 유의",
      detail:
        "「교원휴가에 관한 예규」상 교원 연가는 방학(휴업일) 중 사용이 원칙이며, 수업일 중 사용 시에는 본인·가족의 치료, 경조사, 천재지변 등 특별한 사유와 수업 결·보강 계획이 필요합니다.",
    });
  }
  if (!isBusinessDay(input.startDate, settings.extraHolidays)) {
    warnings.push({
      level: "warning",
      title: "선택한 시작일이 주말 또는 공휴일입니다",
      detail: `연가는 근무일 기준 차감이므로 실제 연가 적용 개시일은 ${formatKoreanDate(span.effectiveStartDate)}부터 산정됩니다.`,
    });
  }

  const metrics: CalcMetric[] = [
    {
      label: isContract ? "계약기간 부여 연차" : "올해 사용가능 연가",
      value: `${entitledDays}일`,
      emphasis: "primary",
      hint: isContract
        ? `계약 ${contractProfile?.contractMonths ?? 12}개월 기준`
        : savedCarryover > 0 || advanceBorrow > 0
        ? `기본 ${baseEntitledDays} + 저축 ${savedCarryover} + 당겨쓰기 ${advanceBorrow}`
        : exemptApplied
        ? `특례 적용 (기본 ${bracket.baseDays}일 전액)`
        : `기본 ${bracket.baseDays}일 × (${activeMonths}/12)`,
    },
    {
      label: "신청 후 잔여 연가",
      value: `${remainingAfter}일`,
      emphasis: remainingAfter < 0 ? "danger" : "neutral",
      hint: `기사용 ${usedDays}일 + 금회 ${requestedDays}일`,
    },
    {
      label: "연가 종료일",
      value: formatKoreanDate(span.endDate),
      emphasis: "neutral",
      hint: `복귀 예정: ${formatKoreanDate(span.returnToWorkDate)}`,
    },
  ];

  const formulaBreakdown = [
    isContract
      ? `신분 구분: 기간제교사(계약제) — ${entitlementExplanation}`
      : `재직기간 기준(${bracket.label}): 기본 연가 ${bracket.baseDays}일`,
    ...(!isContract ? [entitlementExplanation] : []),
    ...(savedCarryover > 0 || advanceBorrow > 0
      ? [
          `가산 연가: 전년도 저축 이월 ${savedCarryover}일 + 다음 연도 당겨쓰기 ${advanceBorrow}일 → 총 ${entitledDays}일`,
        ]
      : []),
    `잔여 연가 산정: ${entitledDays}일 - 기사용 ${usedDays}일 - 신청 ${requestedDays}일 = ${remainingAfter}일`,
    `기간 산정(${input.isSchoolVacation ? "방학/휴업일" : "수업일"} · 주말·공휴일 제외): ${formatKoreanDate(span.effectiveStartDate)} ~ ${formatKoreanDate(span.endDate)} (${requestedDays}근무일, 제외 휴일 ${span.holidaysInRange.length + span.weekendDaysCount}일)`,
  ];

  return {
    category: "annual",
    employmentType,
    categoryLabel: isContract ? "연가 (기간제교사 연차)" : "연가 & 복직 비례 연가",
    subtypeLabel: isContract
      ? `기간제교사 (${contractProfile?.contractMonths ?? 12}개월 계약)`
      : exemptApplied
      ? `${bracket.label} · 휴직 산입 특례`
      : clampedAbsenceMonths > 0
      ? `${bracket.label} · 휴직 ${clampedAbsenceMonths}개월 비례`
      : bracket.label,
    startDate: span.effectiveStartDate,
    endDate: span.endDate,
    returnToWorkDate: span.returnToWorkDate,
    appliedDays: requestedDays,
    calendarSpanDays: span.calendarSpanDays,
    holidayRuleMode: "excluded",
    holidayRuleLabel: "토·일·공휴일 제외 (수업·근무일 차감)",
    holidaysInRange: span.holidaysInRange,
    weekendDaysCount: span.weekendDaysCount,
    metrics,
    formulaBreakdown,
    warnings,
    requiredDocuments: input.isSchoolVacation
      ? ["별도 증빙 서류 불필요 (방학 중 연가 사용)"]
      : [
          "수업일 중 연가 사유 확인 (교원휴가 예규상 특별 사유 기재 권장)",
          "수업 결·보강 계획 사전 수립 및 교무실 협의",
        ],
    offlineNeisDrafts: [
      {
        label: "표준 간결형",
        text: input.isSchoolVacation
          ? `휴업일(방학) 중 개인 사정으로 인한 연가 신청 (${formatKoreanDate(span.effectiveStartDate)}~${formatKoreanDate(span.endDate)}, ${requestedDays}일)`
          : `개인 사정으로 인한 연가 신청 (${formatKoreanDate(span.effectiveStartDate)}~${formatKoreanDate(span.endDate)}, ${requestedDays}일 / 수업 결보강 조치 완료)`,
      },
      {
        label: "복직·사유 상세형",
        text: `가사 정리 및 개인 용무로 연가를 신청합니다. (기간: ${formatKoreanDate(span.effectiveStartDate)}~${formatKoreanDate(span.endDate)}, ${requestedDays}일 / 잔여연가 확인 및 수업·업무 인계 완료)`,
      },
    ],
    markedDays: span.markedDays,
    anonymousScenarioSummary: `신분:${isContract ? "기간제교사" : "정규교원"} | 복무유형: 연가(${isContract ? `계약 ${contractProfile?.contractMonths ?? 12}개월` : `재직기간 ${bracket.label}, 휴직 ${clampedAbsenceMonths}개월, 산입특례:${exemptApplied ? "적용" : "미적용"}`}, 저축이월 ${savedCarryover}일, 당겨쓰기 ${advanceBorrow}일, ${input.isSchoolVacation ? "방학중" : "수업일중"}, 사용가능 ${entitledDays}일, 기사용 ${usedDays}일, 시작일 ${input.startDate}, 신청 ${requestedDays}일, 종료일 ${span.endDate})`,
    entitledAnnualDays: entitledDays,
    remainingAnnualDays: remainingAfter,
  };
}

/**
 * 2. 경조사 특별휴가 계산기 (토·일·공휴일 제외 + 배우자 출산 120일 내 최대 3회 분할 시뮬레이션)
 */
export function calculateFamilyEventLeave(
  input: FamilyEventInput,
  settings: CustomRuleSettings = DEFAULT_CUSTOM_RULE_SETTINGS
): LeaveCalcResult {
  const rule = FAMILY_EVENT_RULES[input.eventCode];
  const baseDays =
    input.customDaysOverride && input.customDaysOverride > 0
      ? input.customDaysOverride
      : input.eventCode === "spouse_birth"
      ? settings.spouseBirthDays
      : rule.defaultDays;

  // 배우자 출산 분할 사용 모드
  if (
    input.eventCode === "spouse_birth" &&
    input.spouseBirthSplitMode &&
    input.spouseBirthSplits &&
    input.spouseBirthSplits.length > 0
  ) {
    const validSplits = input.spouseBirthSplits
      .slice(0, 3)
      .filter((s) => s.startDate && s.days > 0);
    const deliveryDate = input.spouseBirthDeliveryDate || validSplits[0]?.startDate || input.startDate;
    const deadlineDate = addDays(deliveryDate, 120);

    const markedMap = new Map<string, CalendarMarkedDay>();
    const allHolidays: Array<{ date: string; name: string; counted: boolean }> = [];
    let totalWeekendExcluded = 0;
    let totalUsedSplitDays = 0;
    const segmentLines: string[] = [];
    const warnings: CalcWarning[] = [];

    let earliestStart = validSplits[0]?.startDate ?? input.startDate;
    let latestEnd = earliestStart;

    validSplits.forEach((seg, idx) => {
      const segSpan = computeBusinessDaysSpan(
        seg.startDate,
        seg.days,
        settings.extraHolidays,
        settings.extraHolidayLabels
      );
      totalUsedSplitDays += seg.days;
      totalWeekendExcluded += segSpan.weekendDaysCount;
      if (segSpan.effectiveStartDate < earliestStart) earliestStart = segSpan.effectiveStartDate;
      if (segSpan.endDate > latestEnd) latestEnd = segSpan.endDate;

      for (const h of segSpan.holidaysInRange) {
        if (!allHolidays.some((x) => x.date === h.date)) allHolidays.push(h);
      }
      for (const m of segSpan.markedDays) {
        if (m.kind === "return_date") continue;
        markedMap.set(m.date, {
          ...m,
          label: m.kind === "leave_applied" ? `${idx + 1}차` : m.label,
        });
      }

      segmentLines.push(
        `${idx + 1}차 분할(${seg.days}일): ${formatKoreanDate(segSpan.effectiveStartDate)} ~ ${formatKoreanDate(segSpan.endDate)}`
      );

      if (segSpan.endDate > deadlineDate) {
        warnings.push({
          level: "critical",
          title: `${idx + 1}차 분할 종료일이 출산일로부터 120일 기한(${formatKoreanDate(deadlineDate)}) 초과`,
          detail: `배우자 출산휴가는 출산일(${formatKoreanDate(deliveryDate)})로부터 120일 이내에 사용을 개시/완료해야 합니다(세부 기산 기준은 복무요령 원문 확인).`,
        });
      }
    });

    markedMap.set(deliveryDate, {
      date: deliveryDate,
      kind: "delivery_date",
      label: "출산일",
    });
    const finalReturnDate = nextBusinessDay(latestEnd, settings.extraHolidays);
    markedMap.set(finalReturnDate, {
      date: finalReturnDate,
      kind: "return_date",
      label: "최종 복귀",
    });

    const remainingDays = baseDays - totalUsedSplitDays;
    if (remainingDays < 0) {
      warnings.push({
        level: "critical",
        title: `배우자 출산휴가 법정 한도(${baseDays}일) ${Math.abs(remainingDays)}일 초과`,
        detail: `1~${validSplits.length}차 분할 합계가 ${totalUsedSplitDays}일로 설정 기준(${baseDays}일)을 초과했습니다.`,
      });
    } else {
      warnings.push({
        level: "info",
        title: `배우자 출산휴가 ${validSplits.length}회 분할 계산 완료 (잔여 ${remainingDays}일)`,
        detail: `출산일(${formatKoreanDate(deliveryDate)})로부터 120일 기한(${formatKoreanDate(deadlineDate)}) 이내 최대 3회까지 분할 사용 가능합니다.`,
      });
    }

    return {
      category: "family_event",
      categoryLabel: "경조사 특별휴가 (배우자 출산 분할)",
      subtypeLabel: `배우자 출산 ${validSplits.length}회 분할 (기준 ${baseDays}일)`,
      startDate: earliestStart,
      endDate: latestEnd,
      returnToWorkDate: finalReturnDate,
      appliedDays: totalUsedSplitDays,
      calendarSpanDays: diffCalendarDaysInclusive(earliestStart, latestEnd),
      holidayRuleMode: "excluded",
      holidayRuleLabel: "토·일·공휴일 제외 (120일 내 최대 3회 분할)",
      holidaysInRange: allHolidays,
      weekendDaysCount: totalWeekendExcluded,
      metrics: [
        {
          label: "분할 합산 사용일",
          value: `${totalUsedSplitDays}일 / ${baseDays}일`,
          emphasis: remainingDays < 0 ? "danger" : "primary",
          hint: `잔여 ${remainingDays}일 (${validSplits.length}/3회 사용)`,
        },
        {
          label: "120일 사용 기한",
          value: formatKoreanDate(deadlineDate),
          emphasis: latestEnd > deadlineDate ? "danger" : "neutral",
          hint: `출산일 ${formatKoreanDate(deliveryDate)} 기준`,
        },
        {
          label: "최종 종료일",
          value: formatKoreanDate(latestEnd),
          emphasis: "neutral",
          hint: `최종 복귀: ${formatKoreanDate(finalReturnDate)}`,
        },
      ],
      formulaBreakdown: [
        `기준: 배우자 출산휴가 총 ${baseDays}일 (출산일 ${formatKoreanDate(deliveryDate)}, 120일 기한 ${formatKoreanDate(deadlineDate)})`,
        ...segmentLines,
        `분할 합계: ${totalUsedSplitDays}일 사용 / 잔여 ${remainingDays}일 (토·공휴일 자동 제외)`,
      ],
      warnings,
      requiredDocuments: [
        ...rule.requiredDocs,
        "분할 신청 시 각 회차별 나이스 상신(최초 회차에 출생증빙 첨부)",
      ],
      offlineNeisDrafts: [
        {
          label: "표준 분할 상신형",
          text: `배우자 출산 경조사 특별휴가 분할 신청 (${segmentLines.join(" / ")}, 총 ${totalUsedSplitDays}일, 토·공휴일 제외)`,
        },
        {
          label: "상세 확인형",
          text: `배우자 출산(${formatKoreanDate(deliveryDate)})에 따라 출산일로부터 120일 이내 분할 사용(${validSplits.length}회차 합계 ${totalUsedSplitDays}일/${baseDays}일)으로 경조사 특별휴가를 신청합니다.`,
        },
      ],
      markedDays: Array.from(markedMap.values()),
      anonymousScenarioSummary: `복무유형: 배우자 출산휴가 분할 사용(기준 ${baseDays}일, 출산일 ${deliveryDate}, 120일 기한 ${deadlineDate}, ${segmentLines.join(", ")}, 합계 ${totalUsedSplitDays}일, 잔여 ${remainingDays}일)`,
    };
  }

  // 일반 경조사 단일 연속 구간 계산
  const remoteExtra = Math.max(0, Math.min(2, input.remoteExtraDays));
  const totalDays = baseDays + remoteExtra;

  const span = computeBusinessDaysSpan(
    input.startDate,
    totalDays,
    settings.extraHolidays,
    settings.extraHolidayLabels
  );

  const warnings: CalcWarning[] = [];
  if (span.holidaysInRange.length > 0 || span.weekendDaysCount > 0) {
    warnings.push({
      level: "info",
      title: `기간 중 주말·공휴일 ${span.holidaysInRange.length + span.weekendDaysCount}일 자동 제외`,
      detail: `경조사 휴가는 토요일과 공휴일을 휴가 일수에 산입하지 않습니다. 제외된 휴일을 건너뛰어 ${formatKoreanDate(span.endDate)}까지 적용됩니다.`,
    });
  }
  if (input.eventCode === "spouse_birth") {
    warnings.push({
      level: "info",
      title: `배우자 출산휴가 기준 일수 (${baseDays}일) 적용 중`,
      detail: `현재 설정 기준은 ${baseDays}일입니다. '분할 사용 계산(최대 3회)' 스위치를 켜면 120일 이내 분할 일정을 함께 검증할 수 있습니다.`,
    });
  }
  if (remoteExtra > 0) {
    warnings.push({
      level: "warning",
      title: `원격지 왕복 가산일수 ${remoteExtra}일 포함`,
      detail: `원격지(도서·벽지·타 지역 등) 이동에 따른 가산일수는 기관장(교장) 승인이 필요합니다.`,
    });
  }

  const metrics: CalcMetric[] = [
    {
      label: "법정 적용 일수",
      value: `${totalDays}일`,
      emphasis: "primary",
      hint: remoteExtra > 0 ? `기본 ${baseDays}일 + 원격지 ${remoteExtra}일` : `${rule.group} 기준`,
    },
    {
      label: "휴가 종료일",
      value: formatKoreanDate(span.endDate),
      emphasis: "neutral",
      hint: `제외 휴일 ${span.holidaysInRange.length + span.weekendDaysCount}일 건너뜀`,
    },
    {
      label: "출근 복귀일",
      value: formatKoreanDate(span.returnToWorkDate),
      emphasis: "neutral",
      hint: `달력상 총 ${span.calendarSpanDays}일 소요`,
    },
  ];

  const formulaBreakdown = [
    `경조사 유형: ${rule.label} — 기본 ${baseDays}일${remoteExtra > 0 ? ` + 원격지 가산 ${remoteExtra}일 = 총 ${totalDays}일` : ""}`,
    `산입 규칙: 「국가공무원 복무규정」 제20조에 따라 토요일·관공서 공휴일 제외`,
    `적용 기간: ${formatKoreanDate(span.effectiveStartDate)} ~ ${formatKoreanDate(span.endDate)} (${totalDays}근무일)`,
    span.holidaysInRange.length > 0
      ? `건너뛴 공휴일: ${span.holidaysInRange.map((h) => `${h.date}(${h.name})`).join(", ")}`
      : `기간 내 법정 공휴일 없음 (주말 ${span.weekendDaysCount}일 제외)`,
  ];

  return {
    category: "family_event",
    categoryLabel: "경조사 특별휴가",
    subtypeLabel: rule.label,
    startDate: span.effectiveStartDate,
    endDate: span.endDate,
    returnToWorkDate: span.returnToWorkDate,
    appliedDays: totalDays,
    calendarSpanDays: span.calendarSpanDays,
    holidayRuleMode: "excluded",
    holidayRuleLabel: "토·일·공휴일 제외 (자동 건너뜀)",
    holidaysInRange: span.holidaysInRange,
    weekendDaysCount: span.weekendDaysCount,
    metrics,
    formulaBreakdown,
    warnings,
    requiredDocuments: [
      ...rule.requiredDocs,
      "사후 증빙 제출 시 복귀 후 7일 이내 행정실/교무실 확인 권장",
    ],
    offlineNeisDrafts: [
      {
        label: "표준 간결형",
        text: `${rule.label} 경조사 특별휴가 신청 (${formatKoreanDate(span.effectiveStartDate)}~${formatKoreanDate(span.endDate)}, ${totalDays}일 / 토·공휴일 제외)`,
      },
      {
        label: "증빙·업무인계 포함형",
        text: `${rule.label} 사유로 경조사 휴가(${totalDays}일)를 신청합니다. (기간: ${formatKoreanDate(span.effectiveStartDate)}~${formatKoreanDate(span.endDate)}, 복귀예정: ${formatKoreanDate(span.returnToWorkDate)} / 증빙서류 사후 제출 예정)`,
      },
    ],
    markedDays: span.markedDays,
    anonymousScenarioSummary: `복무유형: 경조사 특별휴가(${rule.label}, 시작일 ${input.startDate}, 적용 ${totalDays}일, 원격지 가산 ${remoteExtra}일, 토·공휴일 제외 종료일 ${span.endDate}, 제외 공휴일 ${span.holidaysInRange.map((h) => h.name).join("/") || "없음"})`,
  };
}

/**
 * 3. 출산전후휴가 계산기 (90일 / 120일 / 100일 연속 역일)
 */
export function calculateMaternityLeave(
  input: MaternityLeaveInput,
  settings: CustomRuleSettings = DEFAULT_CUSTOM_RULE_SETTINGS
): LeaveCalcResult {
  const rule = MATERNITY_RULES[input.maternityType];
  const span = computeCalendarDaysSpan(
    input.startDate,
    rule.totalDays,
    settings.extraHolidays,
    input.expectedDeliveryDate,
    settings.extraHolidayLabels
  );

  const startDt = parseIsoDate(input.startDate);
  const deliveryDt = parseIsoDate(input.expectedDeliveryDate);
  const endDt = parseIsoDate(span.endDate);
  const msPerDay = 86_400_000;

  const preDeliveryDays = Math.round((deliveryDt.getTime() - startDt.getTime()) / msPerDay);
  const postDeliveryDays = Math.round((endDt.getTime() - deliveryDt.getTime()) / msPerDay);
  const maxPreDaysAllowed = rule.totalDays - rule.minPostDeliveryDays - 1;
  const earliestRecommendedStart = addDays(input.expectedDeliveryDate, -maxPreDaysAllowed);

  const warnings: CalcWarning[] = [];
  if (preDeliveryDays < 0) {
    warnings.push({
      level: "warning",
      title: "휴가 시작일이 출산 예정일 이후로 입력되었습니다",
      detail: `출산 예정일(${formatKoreanDate(input.expectedDeliveryDate)}) 이전부터 사용하거나 실제 출산일 기준으로 시작일을 맞춰 주세요.`,
    });
  } else if (postDeliveryDays < rule.minPostDeliveryDays) {
    warnings.push({
      level: "critical",
      title: `출산 후 최소 보장 일수(${rule.minPostDeliveryDays}일) 미달! (현재 ${Math.max(0, postDeliveryDays)}일)`,
      detail: `${rule.label}는 출산 후 최소 ${rule.minPostDeliveryDays}일 이상 확보되어야 합니다. 휴가 시작일을 ${formatKoreanDate(earliestRecommendedStart)} 이후로 조정하는 것을 권장합니다.`,
    });
  } else {
    warnings.push({
      level: "info",
      title: `출산 후 ${postDeliveryDays}일 확보 완료 (법정 최소 ${rule.minPostDeliveryDays}일 충족)`,
      detail: `출산전후휴가는 토·일·공휴일을 모두 포함하는 연속 역일(${rule.totalDays}일) 기준으로 산정됩니다.`,
    });
  }

  const metrics: CalcMetric[] = [
    {
      label: "법정 총 휴가일수",
      value: `${rule.totalDays}일 (역일)`,
      emphasis: "primary",
      hint: "토·일·공휴일 모두 산입",
    },
    {
      label: "출산 후 확보 일수",
      value: `${Math.max(0, postDeliveryDays)}일`,
      emphasis: postDeliveryDays < rule.minPostDeliveryDays ? "danger" : "primary",
      hint: `법정 최소 ${rule.minPostDeliveryDays}일 이상`,
    },
    {
      label: "휴가 종료일",
      value: formatKoreanDate(span.endDate),
      emphasis: "neutral",
      hint: `복귀 예정: ${formatKoreanDate(span.returnToWorkDate)}`,
    },
  ];

  const formulaBreakdown = [
    `유형: ${rule.label} — 토·일·공휴일 포함 연속 ${rule.totalDays}일 역일 산정`,
    `휴가 기간: ${formatKoreanDate(input.startDate)} ~ ${formatKoreanDate(span.endDate)}`,
    `출산 예정일(${formatKoreanDate(input.expectedDeliveryDate)}) 기준: 출산 전 ${preDeliveryDays}일 / 출산 후 ${postDeliveryDays}일 확보`,
    `기간 내 포함된 공휴일 ${span.holidaysInRange.length}일 + 주말 ${span.weekendDaysCount}일 (모두 역일 산입)`,
  ];

  return {
    category: "maternity",
    categoryLabel: "출산전후휴가",
    subtypeLabel: rule.label,
    startDate: input.startDate,
    endDate: span.endDate,
    returnToWorkDate: span.returnToWorkDate,
    appliedDays: rule.totalDays,
    calendarSpanDays: rule.totalDays,
    holidayRuleMode: "included",
    holidayRuleLabel: "토·일·공휴일 포함 (연속 역일 계산)",
    holidaysInRange: span.holidaysInRange,
    weekendDaysCount: span.weekendDaysCount,
    metrics,
    formulaBreakdown,
    warnings,
    requiredDocuments: [
      "임신확인서 또는 출산예정일 기재 의사 진단서/소견서 (사전 신청 시)",
      "출생증명서 또는 가족관계증명서 (출산 후 사후 제출)",
      ...(input.maternityType === "multiple"
        ? ["다태아 임신 확인 진단서 (120일 적용 증빙)"]
        : []),
      ...(input.maternityType === "premature"
        ? ["신생아중환자실(NICU) 입원 확인서 등 미숙아 증빙 서류"]
        : []),
    ],
    offlineNeisDrafts: [
      {
        label: "표준 간결형",
        text: `${rule.label} 신청 (${formatKoreanDate(input.startDate)}~${formatKoreanDate(span.endDate)}, 역일 ${rule.totalDays}일 / 출산예정일 ${formatKoreanDate(input.expectedDeliveryDate)})`,
      },
      {
        label: "업무 인계 포함 상세형",
        text: `출산 예정(${formatKoreanDate(input.expectedDeliveryDate)})에 따라 ${rule.label}를 신청합니다. (기간: ${formatKoreanDate(input.startDate)}~${formatKoreanDate(span.endDate)}, 출산 후 ${Math.max(0, postDeliveryDays)}일 확보 / 임신확인서 첨부 및 담당 업무 인계 예정)`,
      },
    ],
    markedDays: span.markedDays,
    anonymousScenarioSummary: `복무유형: 출산전후휴가(${rule.label}, 시작일 ${input.startDate}, 출산예정일 ${input.expectedDeliveryDate}, 역일 ${rule.totalDays}일 종료일 ${span.endDate}, 출산 후 확보 ${postDeliveryDays}일)`,
    postDeliveryDays,
  };
}

/**
 * 4. 육아시간 / 모성보호시간 계산기
 */
export function calculateChildcareMaternalTime(
  input: ChildcareMaternalTimeInput,
  settings: CustomRuleSettings = DEFAULT_CUSTOM_RULE_SETTINGS
): LeaveCalcResult {
  const isChildcare = input.subtype === "childcare";
  const dailyHours = Math.max(1, Math.min(2, input.dailyHours));
  const requestedDays = Math.max(1, input.requestedDays);
  const totalHours = dailyHours * requestedDays;

  const span = computeBusinessDaysSpan(
    input.startDate,
    requestedDays,
    settings.extraHolidays,
    settings.extraHolidayLabels
  );

  const patternLabelMap = {
    late_arrival: "늦은 출근(지각 형태)",
    early_leave: "이른 퇴근(조퇴 형태)",
    outing: "근무 중 외출 형태",
  };
  const patternLabel = patternLabelMap[input.usagePattern];

  const warnings: CalcWarning[] = [];

  let remainingMonthsNote = "";
  if (isChildcare) {
    const usedMonths = Math.max(0, Math.min(36, input.usedChildcareMonths ?? 0));
    const remainingMonths = Math.max(0, 36 - usedMonths);
    remainingMonthsNote = `잔여 ${remainingMonths}개월 (총 36개월 중 ${usedMonths}개월 사용)`;

    if (remainingMonths <= 0) {
      warnings.push({
        level: "critical",
        title: "육아시간 총 사용 한도(36개월) 소진",
        detail: "자녀 1인당 총 36개월 범위를 모두 사용한 상태입니다. 대상 자녀 변경 또는 연가 사용을 검토하세요.",
      });
    }

    if (input.childBirthYearMonth && /^\d{4}-\d{2}$/.test(input.childBirthYearMonth)) {
      const [by, bm] = input.childBirthYearMonth.split("-").map(Number);
      const startDt = parseIsoDate(input.startDate);
      const sy = startDt.getUTCFullYear();
      const sm = startDt.getUTCMonth() + 1;
      const ageMonths = (sy - by) * 12 + (sm - bm);
      const approxAge = Math.floor(ageMonths / 12);
      if (approxAge >= 9) {
        warnings.push({
          level: "warning",
          title: `자녀 연령 확인 필요 (추정 만 ${approxAge}세)`,
          detail:
            "육아시간은 만 8세 이하 또는 초등학교 2학년 이하 자녀가 대상입니다. 초등학교 2학년 재학 중이라면 재학증명서 등으로 대상 여부를 확인하세요.",
        });
      }
    }
  } else {
    const weeks = input.pregnancyWeeks ?? 20;
    warnings.push({
      level: "info",
      title: `모성보호시간 적용 중 (임신 ${weeks}주차 기준)`,
      detail:
        "임신 중인 여성 교원은 임신 기간 내 1일 2시간 범위에서 휴식·병원 진료 등을 위해 사용할 수 있습니다. (1일 최소 근무시간 4시간 이상 확보 원칙)",
    });
  }

  if (input.concurrentCheck === "overtime") {
    warnings.push({
      level: "critical",
      title: "육아·모성보호시간 사용일 시간외근무(초과근무) 제한",
      detail:
        "교육부 「교원 복무업무 처리요령」상 육아시간 또는 모성보호시간을 사용한 날에는 원칙적으로 시간외근무(초과근무)를 명할 수 없습니다. 반드시 업로드된 복무요령 원문 조항으로 재확인하세요.",
    });
  } else if (input.concurrentCheck === "annual_half_day") {
    warnings.push({
      level: "warning",
      title: "연가(조퇴·외출) 병행 시 1일 최소 근무시간(4시간) 확인",
      detail:
        "육아시간·모성보호시간은 1일 최소 근무시간(통상 4시간, 점심시간 제외) 확보가 전제됩니다. 반일 연가(4시간)와 육아시간(2시간)을 같은 날 병행하면 최소 근무시간 미달이 될 수 있으므로 복무요령 예외 규정을 확인하세요.",
    });
  } else if (input.concurrentCheck === "local_trip") {
    warnings.push({
      level: "warning",
      title: "관내 출장 병행 시 출장 여비·시간 중복 점검 필요",
      detail:
        "출장 시간과 육아·모성보호시간이 중복되지 않도록 분리 상신해야 하며, 출장 4시간 이상 여비 지급 기준 충족 여부를 확인하세요.",
    });
  }

  const metrics: CalcMetric[] = [
    {
      label: "1일 사용 시간",
      value: `${dailyHours}시간`,
      emphasis: "primary",
      hint: `${patternLabel} (최소근무 4시간 확보)`,
    },
    {
      label: "기간 총 사용 시간",
      value: `${totalHours}시간 (${requestedDays}일)`,
      emphasis: "neutral",
      hint: `${formatKoreanDate(span.effectiveStartDate)} ~ ${formatKoreanDate(span.endDate)}`,
    },
    {
      label: isChildcare ? "육아시간 잔여 월수" : "적용 가능 한도",
      value: isChildcare ? `${Math.max(0, 36 - (input.usedChildcareMonths ?? 0))}개월` : "임신 전 기간",
      emphasis: "neutral",
      hint: isChildcare ? remainingMonthsNote : "1일 2시간 이내",
    },
  ];

  const formulaBreakdown = [
    `복무 구분: ${isChildcare ? "육아시간 (만 8세 이하 또는 초2 이하, 36개월 범위)" : "모성보호시간 (임신 중 여성 교원)"}`,
    `사용 계획: 1일 ${dailyHours}시간(${patternLabel}) × ${requestedDays}근무일 = 총 ${totalHours}시간`,
    `적용 근무일 구간: ${formatKoreanDate(span.effectiveStartDate)} ~ ${formatKoreanDate(span.endDate)} (주말·공휴일 ${span.holidaysInRange.length + span.weekendDaysCount}일 제외)`,
    `최소 근무시간 점검: 1일 정규근무 8시간 - ${dailyHours}시간 = 근무 ${8 - dailyHours}시간 확보 (기준 4시간 이상)`,
  ];

  const concurrentLabels: Record<string, string> = {
    none: "병행 없음",
    overtime: "같은 날 초과근무(시간외근무) 병행 문의",
    local_trip: "같은 날 관내 출장 병행 문의",
    annual_half_day: "같은 날 연가(조퇴/지각) 병행 문의",
  };

  return {
    category: "childcare_maternal_time",
    categoryLabel: isChildcare ? "육아시간" : "모성보호시간",
    subtypeLabel: `${isChildcare ? "육아시간" : "모성보호시간"} · 1일 ${dailyHours}시간 (${patternLabel})`,
    startDate: span.effectiveStartDate,
    endDate: span.endDate,
    returnToWorkDate: span.returnToWorkDate,
    appliedDays: requestedDays,
    calendarSpanDays: span.calendarSpanDays,
    holidayRuleMode: "excluded",
    holidayRuleLabel: "근무일 기준 1일 2시간 이내 차감",
    holidaysInRange: span.holidaysInRange,
    weekendDaysCount: span.weekendDaysCount,
    metrics,
    formulaBreakdown,
    warnings,
    requiredDocuments: isChildcare
      ? [
          "가족관계증명서 또는 주민등록등본 (최초 신청 시 1회 제출)",
          "만 9세 이상 초등학교 2학년 재학 자녀의 경우 재학증명서 추가",
        ]
      : ["임신확인서 또는 산모수첩 사본 등 임신 증빙 서류 (최초 신청 시 1회)"],
    offlineNeisDrafts: [
      {
        label: "표준 간결형",
        text: isChildcare
          ? `자녀 돌봄을 위한 육아시간 신청 (${formatKoreanDate(span.effectiveStartDate)}~${formatKoreanDate(span.endDate)}, 1일 ${dailyHours}시간 ${patternLabel})`
          : `임신기 건강 보호를 위한 모성보호시간 신청 (${formatKoreanDate(span.effectiveStartDate)}~${formatKoreanDate(span.endDate)}, 1일 ${dailyHours}시간 ${patternLabel})`,
      },
      {
        label: "수업·근무시간 확인형",
        text: isChildcare
          ? `대상 자녀 돌봄 사유로 육아시간(1일 ${dailyHours}시간, ${patternLabel})을 신청합니다. (수업 지장 없음 및 1일 최소근무시간 4시간 이상 확보)`
          : `임신 중 휴식 및 정기 진료를 위해 모성보호시간(1일 ${dailyHours}시간, ${patternLabel})을 신청합니다. (수업·업무 인계 완료 및 최소근무시간 확보)`,
      },
    ],
    markedDays: span.markedDays,
    anonymousScenarioSummary: `복무유형: ${isChildcare ? "육아시간" : "모성보호시간"}(1일 ${dailyHours}시간, ${patternLabel}, ${requestedDays}근무일, ${input.startDate}~${span.endDate}, ${isChildcare ? `자녀출생연월 ${input.childBirthYearMonth ?? "미입력"}, 기사용 ${input.usedChildcareMonths ?? 0}개월` : `임신 ${input.pregnancyWeeks ?? 20}주차`}, 병행조건: ${concurrentLabels[input.concurrentCheck ?? "none"]})`,
  };
}

/**
 * 5. 일반병가 / 공무상병가 / 공가 계산기
 */
export function calculateSickOrOfficialLeave(
  input: SickOfficialInput,
  settings: CustomRuleSettings = DEFAULT_CUSTOM_RULE_SETTINGS,
  employmentType: TeacherEmploymentType = "regular",
  contractProfile?: ContractTeacherProfile
): LeaveCalcResult {
  const isContract = employmentType === "contract";
  const requestedDays = Math.max(1, input.requestedDays);
  const isOfficialLeave = input.subtype === "official_leave";
  const isOfficialSick = input.subtype === "official_sick";
  const isGeneralSick = input.subtype === "general_sick";

  const includeHolidaysForSick =
    !isOfficialLeave && requestedDays >= settings.sickHolidayIncludeThresholdDays;

  const span = includeHolidaysForSick
    ? computeCalendarDaysSpan(
        input.startDate,
        requestedDays,
        settings.extraHolidays,
        undefined,
        settings.extraHolidayLabels
      )
    : computeBusinessDaysSpan(
        input.startDate,
        requestedDays,
        settings.extraHolidays,
        settings.extraHolidayLabels
      );

  const usedSickDays = Math.max(0, input.usedSickDaysThisYear);
  const cumulativeSickDays = isGeneralSick ? usedSickDays + requestedDays : requestedDays;
  const contractInfo =
    isContract && contractProfile
      ? calculateContractTeacherEntitlement(contractProfile, settings)
      : null;
  const annualLimit = isOfficialSick
    ? 180
    : isGeneralSick
    ? contractInfo
      ? contractInfo.paidSickLimitDays
      : 60
    : null;
  const requiresMedicalCertificate =
    isGeneralSick && cumulativeSickDays > settings.sickCertificateThresholdDays;

  const warnings: CalcWarning[] = [];

  if (requiresMedicalCertificate) {
    warnings.push({
      level: "critical",
      title: `의사 진단서 제출 필수! (연 누계 ${cumulativeSickDays}일 > ${settings.sickCertificateThresholdDays}일)`,
      detail: `올해 기사용 병가(${usedSickDays}일)와 금회 신청(${requestedDays}일)의 누계가 ${cumulativeSickDays}일로 ${settings.sickCertificateThresholdDays}일을 초과합니다. 「국가공무원 복무규정」에 따라 반드시 의사 진단서를 첨부해야 합니다.`,
    });
  } else if (isGeneralSick) {
    warnings.push({
      level: "info",
      title: `연 누계 ${cumulativeSickDays}일 (${settings.sickCertificateThresholdDays}일 이내)`,
      detail: `연 누계 ${settings.sickCertificateThresholdDays}일 이내 일반병가는 의사 진단서 없이 진료확인서·처방전·영수증 등 증빙 또는 기관장 확인으로 신청 가능합니다.`,
    });
  }

  if (isContract && isGeneralSick && contractInfo) {
    warnings.push({
      level: "info",
      title: `기간제교사 유급병가 기준 적용 (${contractInfo.paidSickLimitDays}일 한도)`,
      detail: `${contractInfo.sickRuleText}. 한도 초과 시 무급병가로 전환될 수 있으니 행정실·교무실과 확인하세요.`,
    });
  }

  if (includeHolidaysForSick) {
    warnings.push({
      level: "warning",
      title: `${settings.sickHolidayIncludeThresholdDays}일 이상 계속 병가 — 토·일·공휴일 산입 적용`,
      detail: `병가 기간이 연속 ${settings.sickHolidayIncludeThresholdDays}일 이상인 경우 기간 중 토요일과 공휴일이 휴가 일수에 포함(역일 계산)됩니다.`,
    });
  }

  if (annualLimit !== null && cumulativeSickDays > annualLimit) {
    warnings.push({
      level: "critical",
      title: `${isContract ? "계약기간 유급병가" : "연간 법정"} 한도(${annualLimit}일) 초과`,
      detail: `누계 ${cumulativeSickDays}일이 한도(${annualLimit}일)를 초과합니다. ${
        isContract
          ? "초과분은 무급병가 전환 또는 계약 유지 여부를 교감·행정실과 협의하세요."
          : "잔여 연가 활용 또는 질병휴직 전환 여부를 교감·인사담당자와 협의하세요."
      }`,
    });
  }

  const subtypeLabel = isGeneralSick
    ? isContract && annualLimit !== null
      ? `일반병가 (기간제 유급 ${annualLimit}일 한도)`
      : "일반병가 (연 60일 한도)"
    : isOfficialSick
    ? "공무상병가 (연 180일 한도)"
    : `공가 (${input.officialLeaveReason || "법정 공가 사유"})`;

  const metrics: CalcMetric[] = [
    {
      label: isGeneralSick ? "연간 병가 누계" : "금회 적용 일수",
      value: isGeneralSick ? `${cumulativeSickDays}일 / ${annualLimit ?? 60}일` : `${requestedDays}일`,
      emphasis:
        requiresMedicalCertificate ||
        (annualLimit !== null && cumulativeSickDays > annualLimit)
          ? "danger"
          : "primary",
      hint: isGeneralSick
        ? `기사용 ${usedSickDays}일 + 금회 ${requestedDays}일`
        : isOfficialSick
        ? "공무상 요양승인 연계 (연 180일)"
        : "근무일 기준 적용",
    },
    {
      label: isGeneralSick ? "의사 진단서 여부" : "휴일 산입 기준",
      value: isGeneralSick
        ? requiresMedicalCertificate
          ? "진단서 필수"
          : "진단서 불요"
        : includeHolidaysForSick
        ? "공휴일 산입"
        : "공휴일 제외",
      emphasis: requiresMedicalCertificate ? "danger" : "neutral",
      hint: isGeneralSick
        ? `누계 ${settings.sickCertificateThresholdDays}일 초과 기준`
        : `${settings.sickHolidayIncludeThresholdDays}일 이상 시 역일 산입`,
    },
    {
      label: "종료일 / 복귀일",
      value: formatKoreanDate(span.endDate),
      emphasis: "neutral",
      hint: `복귀 예정: ${formatKoreanDate(span.returnToWorkDate)}`,
    },
  ];

  const formulaBreakdown = [
    `복무 구분: ${subtypeLabel}`,
    isGeneralSick
      ? `연간 누계 점검: 기사용 ${usedSickDays}일 + 금회 ${requestedDays}일 = ${cumulativeSickDays}일 (진단서 기준: ${settings.sickCertificateThresholdDays}일 초과)`
      : `신청 일수: ${requestedDays}일`,
    includeHolidaysForSick
      ? `휴일 산입 규칙: ${settings.sickHolidayIncludeThresholdDays}일 이상 계속 사용으로 토·일·공휴일 포함(역일) 산정`
      : `휴일 산입 규칙: 토·일·공휴일 제외 근무일 산정 (제외 휴일 ${span.holidaysInRange.length + span.weekendDaysCount}일)`,
    `적용 기간: ${formatKoreanDate(span.effectiveStartDate)} ~ ${formatKoreanDate(span.endDate)}`,
  ];

  const requiredDocuments = isGeneralSick
    ? requiresMedicalCertificate
      ? [
          "의사 진단서 (필수 — 연 누계 6일 초과)",
          "병가 기간 중 수업 결·보강 계획서",
        ]
      : [
          "진료확인서, 처방전, 통원확인서 등 병원 방문 증빙(학교별 내부 기준 확인)",
          "연 누계 6일 초과 예정 시 의사 진단서 사전 준비",
        ]
    : isOfficialSick
    ? [
        "공무상 요양승인 결정서 (공무원연금공단)",
        "의사 진단서 및 치료 기간 소견서",
      ]
    : [
        `${input.officialLeaveReason || "공가 사유"} 확인 서류 (건강검진 확인서, 훈련 소집필증, 헌혈증서 등)`,
      ];

  return {
    category: "sick_official",
    categoryLabel: isOfficialLeave ? "공가" : isOfficialSick ? "공무상병가" : "일반병가",
    subtypeLabel,
    startDate: span.effectiveStartDate,
    endDate: span.endDate,
    returnToWorkDate: span.returnToWorkDate,
    appliedDays: requestedDays,
    calendarSpanDays: span.calendarSpanDays,
    holidayRuleMode: includeHolidaysForSick ? "conditional_included" : "excluded",
    holidayRuleLabel: includeHolidaysForSick
      ? `${settings.sickHolidayIncludeThresholdDays}일 이상 계속 사용 (토·공휴일 산입)`
      : "토·일·공휴일 제외 (30일 미만)",
    holidaysInRange: span.holidaysInRange,
    weekendDaysCount: span.weekendDaysCount,
    metrics,
    formulaBreakdown,
    warnings,
    requiredDocuments,
    offlineNeisDrafts: isOfficialLeave
      ? [
          {
            label: "표준 간결형",
            text: `${input.officialLeaveReason || "법정 공가 사유"}으로 인한 공가 신청 (${formatKoreanDate(span.effectiveStartDate)}~${formatKoreanDate(span.endDate)}, ${requestedDays}일)`,
          },
          {
            label: "증빙 포함형",
            text: `${input.officialLeaveReason || "법정 공가 사유"} 참여를 위해 공가를 신청합니다. (기간: ${formatKoreanDate(span.effectiveStartDate)}~${formatKoreanDate(span.endDate)}, ${requestedDays}일 / 관련 확인서 사후 제출 예정)`,
          },
        ]
      : [
          {
            label: "표준 간결형",
            text: `${isOfficialSick ? "공무상 요양 치료" : "질병 치료 및 요양"}을 위한 ${isOfficialSick ? "공무상병가" : "일반병가"} 신청 (${formatKoreanDate(span.effectiveStartDate)}~${formatKoreanDate(span.endDate)}, ${requestedDays}일)`,
          },
          {
            label: "증빙·누계 확인형",
            text: `건강 회복 및 병원 진료를 위해 ${isOfficialSick ? "공무상병가" : "일반병가"}(${requestedDays}일${isGeneralSick ? `, 연 누계 ${cumulativeSickDays}일` : ""})를 신청합니다. (${requiresMedicalCertificate ? "의사 진단서 첨부 예정" : "진료 증빙 확인 가능"} / 수업 결보강 조치 완료)`,
          },
        ],
    markedDays: span.markedDays,
    anonymousScenarioSummary: `복무유형: ${subtypeLabel}(시작일 ${input.startDate}, 금회 ${requestedDays}일, 기사용 병가 ${usedSickDays}일, 연 누계 ${cumulativeSickDays}일, 진단서 필수 여부: ${requiresMedicalCertificate ? "필수" : "불요"}, 공휴일 산입 여부: ${includeHolidaysForSick ? "포함(30일이상)" : "제외"}, 종료일 ${span.endDate})`,
    requiresMedicalCertificate,
  };
}

/**
 * 6. 가족돌봄휴가 계산기 (연 10일 한도 · 자녀 1명 유급 2일 / 2명 이상·한부모·장애아동 유급 3일)
 */
export function calculateFamilyCareLeave(
  input: FamilyCareInput,
  settings: CustomRuleSettings = DEFAULT_CUSTOM_RULE_SETTINGS
): LeaveCalcResult {
  const requestedDays = Math.max(1, input.requestedDays);
  const annualMaxTotal = 10;
  const eligibleForPaid =
    input.careReason === "child_school_event" || input.careReason === "child_medical_care";

  const annualPaidLimit =
    input.childrenCount >= 2 || input.isSingleParentOrDisabledChild ? 3 : 2;
  const remainingPaidBefore = eligibleForPaid
    ? Math.max(0, annualPaidLimit - Math.max(0, input.usedPaidDaysThisYear))
    : 0;
  const paidApplied = Math.min(requestedDays, remainingPaidBefore);
  const unpaidApplied = Math.max(0, requestedDays - paidApplied);
  const totalAfter = Math.max(0, input.usedTotalDaysThisYear) + requestedDays;

  const span = computeBusinessDaysSpan(
    input.startDate,
    requestedDays,
    settings.extraHolidays,
    settings.extraHolidayLabels
  );

  const reasonLabels = {
    child_school_event: "자녀 학교 공식 행사·학부모 상담 참여",
    child_medical_care: "자녀 병원 진료·건강검진·예방접종 동행",
    family_care: "조부모·부모·배우자·자녀 질병/사고 돌봄",
  };

  const warnings: CalcWarning[] = [];
  if (totalAfter > annualMaxTotal) {
    warnings.push({
      level: "critical",
      title: `가족돌봄휴가 연간 한도(10일) ${totalAfter - annualMaxTotal}일 초과`,
      detail: `올해 기사용(${input.usedTotalDaysThisYear}일) + 금회(${requestedDays}일) = ${totalAfter}일로 연간 법정 한도(10일)를 초과합니다.`,
    });
  }
  if (!eligibleForPaid) {
    warnings.push({
      level: "info",
      title: "일반 가족(부모·배우자 등) 돌봄 사유 — 무급 가족돌봄휴가 적용",
      detail:
        "국가공무원 복무규정상 유급 가족돌봄휴가(연 2~3일)는 주로 자녀의 어린이집·유치원·학교 공식 행사/상담 또는 자녀 병원 진료·돌봄 사유에 적용되며, 그 외 가족 돌봄은 무급으로 처리됩니다.",
    });
  } else if (unpaidApplied > 0) {
    warnings.push({
      level: "warning",
      title: `금회 신청 중 유급 ${paidApplied}일 + 무급 ${unpaidApplied}일 혼합 적용`,
      detail: `연간 유급 한도(${annualPaidLimit}일) 중 잔여 유급일(${remainingPaidBefore}일)을 초과하는 ${unpaidApplied}일은 무급 가족돌봄휴가로 처리됩니다(보수 일할 감액 유의).`,
    });
  }

  return {
    category: "family_care",
    categoryLabel: "가족돌봄휴가",
    subtypeLabel: `${reasonLabels[input.careReason]} (유급 ${paidApplied}일 / 무급 ${unpaidApplied}일)`,
    startDate: span.effectiveStartDate,
    endDate: span.endDate,
    returnToWorkDate: span.returnToWorkDate,
    appliedDays: requestedDays,
    calendarSpanDays: span.calendarSpanDays,
    holidayRuleMode: "excluded",
    holidayRuleLabel: "토·일·공휴일 제외 (근무일 기준)",
    holidaysInRange: span.holidaysInRange,
    weekendDaysCount: span.weekendDaysCount,
    metrics: [
      {
        label: "유급 / 무급 구분",
        value: `유급 ${paidApplied}일 · 무급 ${unpaidApplied}일`,
        emphasis: unpaidApplied > 0 ? "warning" : "primary",
        hint: `연간 유급 한도 ${annualPaidLimit}일 (자녀 ${input.childrenCount}명)`,
      },
      {
        label: "연간 총 사용 누계",
        value: `${totalAfter}일 / 10일`,
        emphasis: totalAfter > annualMaxTotal ? "danger" : "neutral",
        hint: `기사용 ${input.usedTotalDaysThisYear}일 + 금회 ${requestedDays}일`,
      },
      {
        label: "휴가 종료일",
        value: formatKoreanDate(span.endDate),
        emphasis: "neutral",
        hint: `복귀 예정: ${formatKoreanDate(span.returnToWorkDate)}`,
      },
    ],
    formulaBreakdown: [
      `돌봄 사유: ${reasonLabels[input.careReason]}`,
      `연간 유급 한도: ${annualPaidLimit}일 (${input.childrenCount >= 2 ? "자녀 2명 이상 +1일 가산" : input.isSingleParentOrDisabledChild ? "한부모/장애아동 가산" : "기본 2일"})`,
      `금회 배분: 유급 ${paidApplied}일 + 무급 ${unpaidApplied}일 = 총 ${requestedDays}근무일`,
      `적용 기간: ${formatKoreanDate(span.effectiveStartDate)} ~ ${formatKoreanDate(span.endDate)}`,
    ],
    warnings,
    requiredDocuments: [
      "가족관계증명서 또는 주민등록등본 (최초 1회 확인)",
      input.careReason === "child_school_event"
        ? "어린이집·유치원·학교 가정통신문, 학부모 상담 안내문 등 공식 행사 증빙"
        : input.careReason === "child_medical_care"
        ? "자녀 진료확인서, 예방접종증명서, 영수증 등 병원 방문 증빙"
        : "가족 돌봄 사유 확인서류 (진료확인서 등)",
    ],
    offlineNeisDrafts: [
      {
        label: "표준 간결형",
        text: `${reasonLabels[input.careReason]}을 위한 가족돌봄휴가 신청 (${formatKoreanDate(span.effectiveStartDate)}~${formatKoreanDate(span.endDate)}, 유급 ${paidApplied}일${unpaidApplied > 0 ? `/무급 ${unpaidApplied}일` : ""})`,
      },
      {
        label: "증빙·수업조치 상세형",
        text: `${reasonLabels[input.careReason]} 사유로 가족돌봄휴가(${requestedDays}일, 유급 ${paidApplied}일/무급 ${unpaidApplied}일)를 신청합니다. (증빙서류 첨부 및 수업 결보강 조치 완료)`,
      },
    ],
    markedDays: span.markedDays,
    anonymousScenarioSummary: `복무유형: 가족돌봄휴가(${reasonLabels[input.careReason]}, 자녀 ${input.childrenCount}명, 한부모/장애아동:${input.isSingleParentOrDisabledChild ? "예" : "아니오"}, 시작일 ${input.startDate}, 금회 ${requestedDays}일 중 유급 ${paidApplied}일/무급 ${unpaidApplied}일, 연 누계 ${totalAfter}일/10일)`,
    paidFamilyCareDays: paidApplied,
    unpaidFamilyCareDays: unpaidApplied,
  };
}

/**
 * 7. 임신검진휴가 / 난임치료시술휴가 / 유산·사산휴가 계산기
 */
export function calculateSpecialMaternalLeave(
  input: SpecialMaternalInput,
  settings: CustomRuleSettings = DEFAULT_CUSTOM_RULE_SETTINGS
): LeaveCalcResult {
  if (input.subtype === "prenatal_checkup") {
    const requestedDays = Math.max(1, input.requestedDays);
    const used = Math.max(0, input.usedPrenatalCheckupDays);
    const remainingAfter = 10 - used - requestedDays;
    const span = computeBusinessDaysSpan(
      input.startDate,
      requestedDays,
      settings.extraHolidays,
      settings.extraHolidayLabels
    );

    const warnings: CalcWarning[] = [];
    if (remainingAfter < 0) {
      warnings.push({
        level: "critical",
        title: `임신검진휴가 총 한도(10일) ${Math.abs(remainingAfter)}일 초과`,
        detail: `임신 기간 총 10일 범위에서 사용 가능하며 현재 잔여일은 ${Math.max(0, 10 - used)}일입니다.`,
      });
    } else {
      warnings.push({
        level: "info",
        title: `임신검진휴가 신청 후 잔여 ${remainingAfter}일 (총 10일 범위)`,
        detail: "임신 기간 중 10일 범위 내에서 자유롭게 분할(반일/시간 단위 포함) 사용 가능합니다.",
      });
    }

    return {
      category: "special_maternal",
      categoryLabel: "임신검진휴가",
      subtypeLabel: "임신 기간 총 10일 (토·공휴일 제외)",
      startDate: span.effectiveStartDate,
      endDate: span.endDate,
      returnToWorkDate: span.returnToWorkDate,
      appliedDays: requestedDays,
      calendarSpanDays: span.calendarSpanDays,
      holidayRuleMode: "excluded",
      holidayRuleLabel: "토·일·공휴일 제외 (임신 중 총 10일)",
      holidaysInRange: span.holidaysInRange,
      weekendDaysCount: span.weekendDaysCount,
      metrics: [
        {
          label: "금회 신청 일수",
          value: `${requestedDays}일`,
          emphasis: "primary",
          hint: "분할 사용 가능",
        },
        {
          label: "신청 후 잔여 일수",
          value: `${remainingAfter}일 / 10일`,
          emphasis: remainingAfter < 0 ? "danger" : "neutral",
          hint: `기사용 ${used}일 + 금회 ${requestedDays}일`,
        },
        {
          label: "휴가 종료일",
          value: formatKoreanDate(span.endDate),
          emphasis: "neutral",
          hint: `복귀 예정: ${formatKoreanDate(span.returnToWorkDate)}`,
        },
      ],
      formulaBreakdown: [
        `법정 한도: 임신 기간 중 총 10일 (토·일·공휴일 제외)`,
        `잔여 산정: 10일 - 기사용 ${used}일 - 금회 ${requestedDays}일 = ${remainingAfter}일`,
        `적용 기간: ${formatKoreanDate(span.effectiveStartDate)} ~ ${formatKoreanDate(span.endDate)}`,
      ],
      warnings,
      requiredDocuments: [
        "임신확인서 또는 산모수첩 사본 (최초 1회)",
        "정기 산전검진 진료확인서 또는 영수증(학교 내부 기준 확인)",
      ],
      offlineNeisDrafts: [
        {
          label: "표준 간결형",
          text: `산전 정기검진을 위한 임신검진휴가 신청 (${formatKoreanDate(span.effectiveStartDate)}~${formatKoreanDate(span.endDate)}, ${requestedDays}일 / 누계 ${used + requestedDays}일)`,
        },
        {
          label: "상세 확인형",
          text: `임신 중 정기 산전검진 수검을 위해 임신검진휴가(${requestedDays}일)를 신청합니다. (잔여 ${Math.max(0, remainingAfter)}일 / 수업 결보강 조치 완료)`,
        },
      ],
      markedDays: span.markedDays,
      anonymousScenarioSummary: `복무유형: 임신검진휴가(시작일 ${input.startDate}, 금회 ${requestedDays}일, 기사용 ${used}일, 잔여 ${remainingAfter}일)`,
    };
  }

  if (input.subtype === "infertility") {
    const methodRule = INFERTILITY_METHOD_RULES[input.infertilityMethod];
    const span = computeBusinessDaysSpan(
      input.startDate,
      methodRule.days,
      settings.extraHolidays,
      settings.extraHolidayLabels
    );

    return {
      category: "special_maternal",
      categoryLabel: "난임치료시술휴가",
      subtypeLabel: methodRule.label,
      startDate: span.effectiveStartDate,
      endDate: span.endDate,
      returnToWorkDate: span.returnToWorkDate,
      appliedDays: methodRule.days,
      calendarSpanDays: span.calendarSpanDays,
      holidayRuleMode: "excluded",
      holidayRuleLabel: "토·일·공휴일 제외 (시술 회차별 부여)",
      holidaysInRange: span.holidaysInRange,
      weekendDaysCount: span.weekendDaysCount,
      metrics: [
        {
          label: "법정 부여 일수",
          value: `${methodRule.days}일`,
          emphasis: "primary",
          hint: methodRule.label,
        },
        {
          label: "휴가 종료일",
          value: formatKoreanDate(span.endDate),
          emphasis: "neutral",
          hint: `제외 휴일 ${span.holidaysInRange.length + span.weekendDaysCount}일`,
        },
        {
          label: "출근 복귀일",
          value: formatKoreanDate(span.returnToWorkDate),
          emphasis: "neutral",
          hint: "난자채취·이식일 분할 가능",
        },
      ],
      formulaBreakdown: [
        `시술 유형: ${methodRule.label}`,
        `적용 기준: ${methodRule.note}`,
        `적용 기간: ${formatKoreanDate(span.effectiveStartDate)} ~ ${formatKoreanDate(span.endDate)}`,
      ],
      warnings: [
        {
          level: "info",
          title: "난임치료시술휴가 개인정보(진단명) 보호 안내",
          detail:
            "나이스 상신 시 상세 병명 대신 '난임치료시술'로 기재하고, 난임시술 확인서는 행정실/복무담당자에게 비공개 제출하세요.",
        },
      ],
      requiredDocuments: [
        "난임치료시술 확인서 또는 시술 예정 확인서(병원 발급)",
      ],
      offlineNeisDrafts: [
        {
          label: "표준 간결형",
          text: `난임치료시술 특별휴가 신청 (${formatKoreanDate(span.effectiveStartDate)}~${formatKoreanDate(span.endDate)}, ${methodRule.days}일)`,
        },
        {
          label: "증빙·수업조치 포함형",
          text: `난임치료시술 및 회복을 위해 특별휴가(${methodRule.days}일)를 신청합니다. (시술 확인서 별도 제출 및 수업 결보강 조치 완료)`,
        },
      ],
      markedDays: span.markedDays,
      anonymousScenarioSummary: `복무유형: 난임치료시술휴가(${methodRule.label}, 시작일 ${input.startDate}, 적용 ${methodRule.days}일, 종료일 ${span.endDate})`,
    };
  }

  // 유산·사산휴가 (역일 연속 산입)
  const weeks = Math.max(1, Math.min(42, input.miscarriageWeeks || 10));
  const { days, bracketLabel } = getMiscarriageDaysByWeeks(weeks);
  const span = computeCalendarDaysSpan(
    input.startDate,
    days,
    settings.extraHolidays,
    undefined,
    settings.extraHolidayLabels
  );

  return {
    category: "special_maternal",
    categoryLabel: "유산·사산휴가",
    subtypeLabel: bracketLabel,
    startDate: input.startDate,
    endDate: span.endDate,
    returnToWorkDate: span.returnToWorkDate,
    appliedDays: days,
    calendarSpanDays: days,
    holidayRuleMode: "included",
    holidayRuleLabel: "토·일·공휴일 포함 (연속 역일 계산)",
    holidaysInRange: span.holidaysInRange,
    weekendDaysCount: span.weekendDaysCount,
    metrics: [
      {
        label: "임신 주수별 법정 일수",
        value: `${days}일 (역일)`,
        emphasis: "primary",
        hint: bracketLabel,
      },
      {
        label: "휴가 종료일",
        value: formatKoreanDate(span.endDate),
        emphasis: "neutral",
        hint: "토·일·공휴일 모두 산입",
      },
      {
        label: "출근 복귀일",
        value: formatKoreanDate(span.returnToWorkDate),
        emphasis: "neutral",
        hint: "배우자 유산·사산휴가(5일) 별도 확인",
      },
    ],
    formulaBreakdown: [
      `임신 주수 구간: ${weeks}주 → ${bracketLabel}`,
      `산입 규칙: 유산·사산일로부터 토·일·공휴일 포함 연속 역일 ${days}일`,
      `적용 기간: ${formatKoreanDate(input.startDate)} ~ ${formatKoreanDate(span.endDate)}`,
    ],
    warnings: [
      {
        level: "info",
        title: "배우자 유산·사산휴가(2025 개정 5일) 참고",
        detail:
          "2025년 개정 「국가공무원 복무규정」에 따라 배우자도 5일 범위에서 유산·사산휴가를 신청할 수 있습니다. 소속 교육청 최신 지침을 확인하세요.",
      },
    ],
    requiredDocuments: [
      "임신 주수가 기재된 의사 진단서 또는 의료기관 확인서",
    ],
    offlineNeisDrafts: [
      {
        label: "표준 간결형",
        text: `유산·사산 특별휴가 신청 (${formatKoreanDate(input.startDate)}~${formatKoreanDate(span.endDate)}, 역일 ${days}일)`,
      },
      {
        label: "상세 확인형",
        text: `건강 회복 및 안정을 위해 유산·사산 특별휴가(${days}일)를 신청합니다. (의료기관 확인서 별도 제출 예정)`,
      },
    ],
    markedDays: span.markedDays,
    anonymousScenarioSummary: `복무유형: 유산·사산휴가(임신 ${weeks}주, ${bracketLabel}, 시작일 ${input.startDate}, 역일 ${days}일, 종료일 ${span.endDate})`,
  };
}

/**
 * 8. 교육공무원법 제41조 연수 (근무지 외 연수)
 */
export function calculateArticle41Training(
  input: Article41TrainingInput,
  settings: CustomRuleSettings = DEFAULT_CUSTOM_RULE_SETTINGS
): LeaveCalcResult {
  const requestedDays = Math.max(1, input.requestedDays);
  const span = computeBusinessDaysSpan(
    input.startDate,
    requestedDays,
    settings.extraHolidays,
    settings.extraHolidayLabels
  );

  const typeLabels = {
    self_research: "자기주도 교재연구·수업 준비",
    institution_training: "연수기관·학회·직무연수 수강",
    graduate_study: "교육대학원·학위과정 연구",
  };

  const warnings: CalcWarning[] = [];
  if (!input.isVacationPeriod) {
    warnings.push({
      level: "critical",
      title: "수업일 중 교육공무원법 제41조 연수는 원칙적으로 허가 불가",
      detail:
        "제41조 근무지 외 연수는 수업에 지장이 없는 방학(휴업일) 중에 학교장 승인을 받아 실시하는 것이 원칙입니다. 수업일 중에는 출장 또는 연가로 구분해 상신해야 합니다.",
    });
  } else {
    warnings.push({
      level: "info",
      title: "방학(휴업일) 중 제41조 연수 사전 승인 요건 충족",
      detail:
        "연수 목적·장소·내용을 구체적으로 명시한 연수계획서를 사전 결재받아야 하며, 사적 여행 목적 사용은 복무 감사 지적 대상입니다.",
    });
  }

  if (input.isOverseas) {
    warnings.push({
      level: "warning",
      title: "국외 제41조 연수 — 공무외 국외여행(연가) 구분 철저",
      detail:
        "국외에서 실시하는 제41조 연수는 실제 교육·연구 목적 증빙(학회 등록증, 기관 방문 계획서 등)이 명확해야 하며, 개인 관광 일정이 포함되면 해당 일자는 연가로 분리 신청해야 합니다.",
    });
  }

  return {
    category: "article41_training",
    categoryLabel: "교육공무원법 제41조 연수",
    subtypeLabel: `${typeLabels[input.trainingType]}${input.isOverseas ? " (국외)" : " (국내)"}`,
    startDate: span.effectiveStartDate,
    endDate: span.endDate,
    returnToWorkDate: span.returnToWorkDate,
    appliedDays: requestedDays,
    calendarSpanDays: span.calendarSpanDays,
    holidayRuleMode: "excluded",
    holidayRuleLabel: "방학·휴업일 평일 기준 (근무지 외 연수)",
    holidaysInRange: span.holidaysInRange,
    weekendDaysCount: span.weekendDaysCount,
    metrics: [
      {
        label: "연수 신청 일수",
        value: `${requestedDays}일`,
        emphasis: input.isVacationPeriod ? "primary" : "danger",
        hint: input.isVacationPeriod ? "방학·휴업일 적격" : "수업일 불가 경고",
      },
      {
        label: "연수 종료일",
        value: formatKoreanDate(span.endDate),
        emphasis: "neutral",
        hint: `복귀 예정: ${formatKoreanDate(span.returnToWorkDate)}`,
      },
      {
        label: "승인·보고 요건",
        value: input.isOverseas ? "국외 증빙 필수" : "계획서·결과보고",
        emphasis: input.isOverseas ? "warning" : "neutral",
        hint: "학교장 사전 승인 필수",
      },
    ],
    formulaBreakdown: [
      `법적 근거: 「교육공무원법」 제41조 (연수기관 및 근무장소 외에서의 연수)`,
      `연수 유형: ${typeLabels[input.trainingType]} (${input.isOverseas ? "국외" : "국내"}) / 기간구분: ${input.isVacationPeriod ? "방학·휴업일" : "수업일(제한)"}`,
      `적용 기간: ${formatKoreanDate(span.effectiveStartDate)} ~ ${formatKoreanDate(span.endDate)} (${requestedDays}평일, 주말·공휴일 ${span.holidaysInRange.length + span.weekendDaysCount}일 제외)`,
    ],
    warnings,
    requiredDocuments: [
      "제41조 연수계획서 (연수 목적, 장소, 일자별 세부 내용 명시 · 사전 결재)",
      "연수 종료 후 결과보고서 또는 이수증 (학교·시도교육청 지침 확인)",
      ...(input.isOverseas
        ? ["국외 연수 관련 기관 초청장·학회 등록증·일정표 등 공적 연수 증빙"]
        : []),
    ],
    offlineNeisDrafts: [
      {
        label: "표준 간결형",
        text: `방학 중 ${typeLabels[input.trainingType]}을 위한 교육공무원법 제41조 근무지 외 연수 신청 (${formatKoreanDate(span.effectiveStartDate)}~${formatKoreanDate(span.endDate)}, ${requestedDays}일)`,
      },
      {
        label: "계획서 첨부 상세형",
        text: `휴업일(방학) 기간 중 교육과정 연구 및 전문성 신장(${typeLabels[input.trainingType]})을 위해 교육공무원법 제41조 연수를 신청합니다. (연수계획서 사전 첨부 및 연수 종료 후 결과 보고 예정)`,
      },
    ],
    markedDays: span.markedDays,
    anonymousScenarioSummary: `복무유형: 교육공무원법 제41조 연수(${typeLabels[input.trainingType]}, ${input.isOverseas ? "국외" : "국내"}, ${input.isVacationPeriod ? "방학중" : "수업일중"}, 시작일 ${input.startDate}, ${requestedDays}일, 종료일 ${span.endDate})`,
  };
}

/**
 * 9. 장기재직휴가 계산기 (2025.7 국가공무원 복무규정 신설)
 * - 재직 10년 이상 20년 미만: 5일 / 20년 이상: 7일 (토·공휴일 제외)
 */
export function calculateLongServiceLeave(
  input: LongServiceInput,
  settings: CustomRuleSettings = DEFAULT_CUSTOM_RULE_SETTINGS
): LeaveCalcResult {
  const rule = LONG_SERVICE_BRACKETS[input.bracket];
  const used = Math.max(0, input.usedDaysInBracket);
  const requestedDays = Math.max(1, input.requestedDays);
  const remainingAfter = rule.totalDays - used - requestedDays;

  const span = computeBusinessDaysSpan(
    input.startDate,
    requestedDays,
    settings.extraHolidays,
    settings.extraHolidayLabels
  );

  const warnings: CalcWarning[] = [];
  if (remainingAfter < 0) {
    warnings.push({
      level: "critical",
      title: `장기재직휴가 구간 한도(${rule.totalDays}일) ${Math.abs(remainingAfter)}일 초과`,
      detail: `${rule.label} 구간에서 기사용(${used}일)을 제외한 잔여일은 ${Math.max(0, rule.totalDays - used)}일입니다.`,
    });
  } else {
    warnings.push({
      level: "info",
      title: `장기재직휴가 신청 후 잔여 ${remainingAfter}일 (${rule.label})`,
      detail:
        "장기재직휴가는 토·일·공휴일을 제외한 근무일 기준으로 차감되며, 해당 재직기간 구간 내 분할 사용 및 소멸 시효는 소속 교육청 세부 지침을 확인하세요.",
    });
  }

  return {
    category: "long_service",
    categoryLabel: "장기재직휴가",
    subtypeLabel: rule.label,
    startDate: span.effectiveStartDate,
    endDate: span.endDate,
    returnToWorkDate: span.returnToWorkDate,
    appliedDays: requestedDays,
    calendarSpanDays: span.calendarSpanDays,
    holidayRuleMode: "excluded",
    holidayRuleLabel: "토·일·공휴일 제외 (재직구간별 5~7일)",
    holidaysInRange: span.holidaysInRange,
    weekendDaysCount: span.weekendDaysCount,
    metrics: [
      {
        label: "구간 부여 / 잔여",
        value: `잔여 ${remainingAfter}일 / ${rule.totalDays}일`,
        emphasis: remainingAfter < 0 ? "danger" : "primary",
        hint: `기사용 ${used}일 + 금회 ${requestedDays}일`,
      },
      {
        label: "휴가 종료일",
        value: formatKoreanDate(span.endDate),
        emphasis: "neutral",
        hint: `제외 휴일 ${span.holidaysInRange.length + span.weekendDaysCount}일`,
      },
      {
        label: "출근 복귀일",
        value: formatKoreanDate(span.returnToWorkDate),
        emphasis: "neutral",
        hint: "분할 사용 가능",
      },
    ],
    formulaBreakdown: [
      `법적 근거: 「국가공무원 복무규정」 제20조 장기재직휴가 (2025.7 신설)`,
      `재직 구간: ${rule.label} — 잔여 산정: ${rule.totalDays}일 - 기사용 ${used}일 - 금회 ${requestedDays}일 = ${remainingAfter}일`,
      `적용 기간: ${formatKoreanDate(span.effectiveStartDate)} ~ ${formatKoreanDate(span.endDate)}`,
    ],
    warnings,
    requiredDocuments: [
      "별도 증빙 서류 불필요 (나이스 재직기간·임용일 기준 자동 확인)",
      "수업일 사용 시 수업 결·보강 계획 사전 수립 권장",
    ],
    offlineNeisDrafts: [
      {
        label: "표준 간결형",
        text: `장기재직 특별휴가 신청 (${formatKoreanDate(span.effectiveStartDate)}~${formatKoreanDate(span.endDate)}, ${requestedDays}일 / ${rule.label})`,
      },
      {
        label: "수업·업무조치 포함형",
        text: `${rule.label} 장기재직휴가(${requestedDays}일)를 신청합니다. (기간: ${formatKoreanDate(span.effectiveStartDate)}~${formatKoreanDate(span.endDate)} / 수업 결보강 및 업무 인계 조치 완료)`,
      },
    ],
    markedDays: span.markedDays,
    anonymousScenarioSummary: `복무유형: 장기재직휴가(${rule.label}, 기사용 ${used}일, 시작일 ${input.startDate}, 금회 ${requestedDays}일, 잔여 ${remainingAfter}일, 종료일 ${span.endDate})`,
  };
}

/**
 * 연도 경계(12월 말 ~ 1월 초)에 걸친 복무의 연도별 일수 분할 산정
 */
export function buildYearSplitBreakdown(result: LeaveCalcResult): YearSplitSegment[] | undefined {
  if (result.startDate.slice(0, 4) === result.endDate.slice(0, 4)) {
    return undefined;
  }

  const countedKinds =
    result.holidayRuleMode === "excluded"
      ? new Set(["leave_applied"])
      : new Set(["leave_applied", "holiday_included", "weekend_included", "delivery_date"]);

  const byYear = new Map<number, string[]>();
  for (const m of result.markedDays) {
    if (!countedKinds.has(m.kind)) continue;
    const yr = Number(m.date.slice(0, 4));
    const list = byYear.get(yr) ?? [];
    list.push(m.date);
    byYear.set(yr, list);
  }

  if (byYear.size < 2) return undefined;

  return Array.from(byYear.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([year, dates]) => {
      const sorted = [...dates].sort();
      return {
        year,
        startDate: sorted[0],
        endDate: sorted[sorted.length - 1],
        appliedDays: sorted.length,
      };
    });
}

function enrichCalcResult(
  result: LeaveCalcResult,
  employmentType: TeacherEmploymentType
): LeaveCalcResult {
  const warnings = [...result.warnings];
  const formulaBreakdown = [...result.formulaBreakdown];
  const offlineNeisDrafts = [...result.offlineNeisDrafts];

  // 1. 공휴일 미등록 연도 안내
  if (
    !isHolidayYearSupported(result.startDate) ||
    !isHolidayYearSupported(result.endDate)
  ) {
    warnings.push({
      level: "warning",
      title: `법정 공휴일 미등록 연도 포함 (지원 범위: ${SUPPORTED_HOLIDAY_YEAR_MIN}~${SUPPORTED_HOLIDAY_YEAR_MAX}년)`,
      detail:
        "해당 연도의 음력 공휴일·대체공휴일이 자동 반영되지 않을 수 있으니 '기준 설정'에서 공휴일을 직접 추가하거나 달력을 재확인하세요.",
    });
  }

  // 2. 연도 경계(12월 말 ~ 1월 초) 자동 분할 판정
  const yearSplitBreakdown = buildYearSplitBreakdown(result);
  if (yearSplitBreakdown && yearSplitBreakdown.length >= 2) {
    const splitSummary = yearSplitBreakdown
      .map(
        (seg) =>
          `${seg.year}년 ${seg.appliedDays}일(${formatKoreanDate(seg.startDate)}~${formatKoreanDate(seg.endDate)})`
      )
      .join(" + ");

    warnings.push({
      level: "warning",
      title: `연도 경계(12월~1월) 걸쳐 있음 — 나이스 연도별 ${yearSplitBreakdown.length}건 분리 상신 권장`,
      detail: `연도별 귀속 일수: ${splitSummary}. 나이스(NEIS)는 연가·병가·가족돌봄 일수를 연도별로 집계하므로 해가 바뀌는 기간은 연도별로 나누어 상신해야 합니다.`,
    });
    formulaBreakdown.push(`연도별 귀속 분할: ${splitSummary}`);
    offlineNeisDrafts.push({
      label: "연도별 분리 상신용 안내",
      text: yearSplitBreakdown
        .map(
          (seg, i) =>
            `[${i + 1}건·${seg.year}년 귀속] ${result.categoryLabel} (${formatKoreanDate(seg.startDate)}~${formatKoreanDate(seg.endDate)}, ${seg.appliedDays}일)`
        )
        .join(" / "),
    });
  }

  return {
    ...result,
    employmentType,
    warnings,
    formulaBreakdown,
    offlineNeisDrafts,
    yearSplitBreakdown,
    payImpactGuide: buildPayImpactGuide(result, employmentType),
  };
}

/**
 * 통합 진입점: 선택된 복무 카테고리와 교원 신분에 따라 결정론적 계산 실행
 */
export function runLeaveSimulation(
  input: LeaveSimulationInput,
  settings: CustomRuleSettings = DEFAULT_CUSTOM_RULE_SETTINGS
): LeaveCalcResult {
  const emp = input.employmentType ?? "regular";
  let rawResult: LeaveCalcResult;

  switch (input.category) {
    case "annual":
      rawResult = calculateAnnualLeave(input.annual, settings, emp, input.contractProfile);
      break;
    case "family_event":
      rawResult = calculateFamilyEventLeave(input.familyEvent, settings);
      break;
    case "maternity":
      rawResult = calculateMaternityLeave(input.maternity, settings);
      break;
    case "childcare_maternal_time":
      rawResult = calculateChildcareMaternalTime(input.childcareTime, settings);
      break;
    case "sick_official":
      rawResult = calculateSickOrOfficialLeave(
        input.sickOfficial,
        settings,
        emp,
        input.contractProfile
      );
      break;
    case "family_care":
      rawResult = calculateFamilyCareLeave(input.familyCare, settings);
      break;
    case "special_maternal":
      rawResult = calculateSpecialMaternalLeave(input.specialMaternal, settings);
      break;
    case "article41_training":
      rawResult = calculateArticle41Training(input.article41, settings);
      break;
    case "long_service":
      rawResult = calculateLongServiceLeave(input.longService, settings);
      break;
  }

  return enrichCalcResult(rawResult, emp);
}
