import { getHolidayName } from "../../constants/koreanHolidays";
import {
  ANNUAL_LEAVE_SERVICE_BRACKETS,
  DEFAULT_CUSTOM_RULE_SETTINGS,
  FAMILY_EVENT_RULES,
  MATERNITY_RULES,
} from "../../constants/leaveRuleTables";
import type {
  AnnualLeaveInput,
  CalcMetric,
  CalcWarning,
  CalendarMarkedDay,
  ChildcareMaternalTimeInput,
  CustomRuleSettings,
  FamilyEventInput,
  LeaveCalcResult,
  LeaveSimulationInput,
  MaternityLeaveInput,
  SickOfficialInput,
} from "../../types/leaveCalc";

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
 * (시작일이 주말·공휴일이어도 기간 내 휴일은 자동 건너뛰어 N근무일 확보)
 */
export function computeBusinessDaysSpan(
  startDate: string,
  businessDays: number,
  extraHolidays: string[] = []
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
    const holidayName = getHolidayName(cursor, extraHolidays);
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
  deliveryDate?: string
): BusinessSpanSummary {
  const safeDays = Math.max(1, Math.floor(calendarDays));
  const endDate = addDays(startDate, safeDays - 1);
  let weekendDaysCount = 0;
  const holidaysInRange: Array<{ date: string; name: string; counted: boolean }> = [];
  const markedDays: CalendarMarkedDay[] = [];

  for (let i = 0; i < safeDays; i += 1) {
    const cur = addDays(startDate, i);
    const holidayName = getHolidayName(cur, extraHolidays);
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
 * - 휴직/미근무 월수 비례식: (12 - 휴직월수) / 12 × 재직기간별 기본연가 (소수 첫째 자리 반올림)
 */
export function calculateAnnualLeave(
  input: AnnualLeaveInput,
  settings: CustomRuleSettings = DEFAULT_CUSTOM_RULE_SETTINGS
): LeaveCalcResult {
  const bracket =
    ANNUAL_LEAVE_SERVICE_BRACKETS.find((b) => b.id === input.serviceBracketId) ??
    ANNUAL_LEAVE_SERVICE_BRACKETS[ANNUAL_LEAVE_SERVICE_BRACKETS.length - 1];

  const clampedAbsenceMonths = Math.max(0, Math.min(12, input.leaveOfAbsenceMonths));
  const activeMonths = 12 - clampedAbsenceMonths;
  const rawProRated = (activeMonths / 12) * bracket.baseDays;
  const entitledDays = Math.round(rawProRated);
  const usedDays = Math.max(0, input.usedDaysThisYear);
  const requestedDays = Math.max(1, input.requestedDays);
  const remainingBefore = Math.max(0, entitledDays - usedDays);
  const remainingAfter = entitledDays - usedDays - requestedDays;

  const span = computeBusinessDaysSpan(
    input.startDate,
    requestedDays,
    settings.extraHolidays
  );

  const warnings: CalcWarning[] = [];
  if (remainingAfter < 0) {
    warnings.push({
      level: "critical",
      title: `당해 연도 잔여 연가 ${Math.abs(remainingAfter)}일 초과`,
      detail: `비례 산정 연가(${entitledDays}일)에서 기사용(${usedDays}일)을 제외한 잔여 연가는 ${remainingBefore}일입니다. 초과분은 다음 연도 연가 당겨쓰기 가능 여부 또는 무단결근 방지 조치를 교감·복무담당자와 확인하세요.`,
    });
  }
  if (clampedAbsenceMonths > 0) {
    warnings.push({
      level: "info",
      title: "휴직·복직 비례 연가 산정 적용",
      detail: `사실상 직무에 종사하지 않은 기간(${clampedAbsenceMonths}개월)을 제외한 ${activeMonths}개월 기준 월할 계산(${rawProRated.toFixed(2)}일 → 소수 첫째 자리 반올림 ${entitledDays}일)이 적용되었습니다. 육아휴직·공무상질병휴직 등 법령상 근무기간 산입 예외 해당 여부는 복무요령 원문을 확인하세요.`,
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
      label: "올해 부여 연가",
      value: `${entitledDays}일`,
      emphasis: "primary",
      hint: `기본 ${bracket.baseDays}일 × (${activeMonths}/12)`,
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
    `재직기간 기준(${bracket.label}): 기본 연가 ${bracket.baseDays}일`,
    clampedAbsenceMonths > 0
      ? `월할 비례 계산: (12 - ${clampedAbsenceMonths}) ÷ 12 × ${bracket.baseDays} = ${rawProRated.toFixed(2)}일 → 반올림 ${entitledDays}일`
      : `휴직·미근무 기간 없음: 기본 연가 ${entitledDays}일 전액 부여`,
    `잔여 연가 산정: ${entitledDays}일 - 기사용 ${usedDays}일 - 신청 ${requestedDays}일 = ${remainingAfter}일`,
    `기간 산정(주말·공휴일 제외): ${formatKoreanDate(span.effectiveStartDate)} ~ ${formatKoreanDate(span.endDate)} (실제 근무일 ${requestedDays}일, 제외 휴일 ${span.holidaysInRange.length + span.weekendDaysCount}일)`,
  ];

  return {
    category: "annual",
    categoryLabel: "연가 & 복직 비례 연가",
    subtypeLabel:
      clampedAbsenceMonths > 0 ? `${bracket.label} · 휴직 ${clampedAbsenceMonths}개월 비례` : bracket.label,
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
    requiredDocuments: [
      "별도 증빙 서류 불필요 (교원 수업 결·보강 계획 사전 확인)",
      "수업일 중 연가 사용 시 나이스 상신 사유 및 수업 대체 방안 기재 권장",
    ],
    offlineNeisDrafts: [
      {
        label: "표준 간결형",
        text: `개인 사정으로 인한 연가 신청 (${formatKoreanDate(span.effectiveStartDate)}~${formatKoreanDate(span.endDate)}, ${requestedDays}일 / 수업 결보강 조치 완료)`,
      },
      {
        label: "복직·가사 사유 상세형",
        text: `가사 정리 및 개인 용무로 연가를 신청합니다. (기간: ${formatKoreanDate(span.effectiveStartDate)}~${formatKoreanDate(span.endDate)}, ${requestedDays}일 / 잔여연가 확인 및 수업·업무 인계 완료)`,
      },
    ],
    markedDays: span.markedDays,
    anonymousScenarioSummary: `복무유형: 연가(재직기간 ${bracket.label}, 당해연도 휴직 ${clampedAbsenceMonths}개월, 비례산정 ${entitledDays}일, 기사용 ${usedDays}일, 시작일 ${input.startDate}, 신청 ${requestedDays}일, 종료일 ${span.endDate})`,
    entitledAnnualDays: entitledDays,
    remainingAnnualDays: remainingAfter,
  };
}

/**
 * 2. 경조사 특별휴가 계산기 (토·일·공휴일 제외)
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

  const remoteExtra = Math.max(0, Math.min(2, input.remoteExtraDays));
  const totalDays = baseDays + remoteExtra;

  const span = computeBusinessDaysSpan(
    input.startDate,
    totalDays,
    settings.extraHolidays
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
      detail: `현재 설정 기준은 ${baseDays}일입니다. 시도교육청별 시행 시기 또는 다태아(25일) 해당 여부에 따라 우측 상단 '기준 설정'에서 일수를 변경할 수 있습니다.`,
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
 * 3. 출산전후휴가 계산기 (90일 / 120일 / 100일 연속 역일 계산 + 출산 후 45/60일 보장 검증)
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
    input.expectedDeliveryDate
  );

  // 출산 전 일수 (시작일 ~ 출산 예정일 당일 포함 여부: 출산일 당일은 통상 출산 전 또는 출산일로 보며, 출산 후 확보일수는 출산 예정일 익일부터 종료일까지로 보수적 검증)
  const startDt = parseIsoDate(input.startDate);
  const deliveryDt = parseIsoDate(input.expectedDeliveryDate);
  const endDt = parseIsoDate(span.endDate);
  const msPerDay = 86_400_000;

  const preDeliveryDays = Math.round((deliveryDt.getTime() - startDt.getTime()) / msPerDay);
  const postDeliveryDays = Math.round((endDt.getTime() - deliveryDt.getTime()) / msPerDay);
  // 최소 출산 후 일수 확보를 위한 가장 빠른 권장 시작일 = 출산예정일 - (총일수 - 최소출산후일수 - 1)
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
    settings.extraHolidays
  );

  const patternLabelMap = {
    late_arrival: "늦은 출근(지각 형태)",
    early_leave: "이른 퇴근(조퇴 형태)",
    outing: "근무 중 외출 형태",
  };
  const patternLabel = patternLabelMap[input.usagePattern];

  const warnings: CalcWarning[] = [];

  // 자녀 연령 검증 (육아시간: 만 8세 이하 또는 초2 이하, 36개월 한도)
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

  // 병행 사용 예외 경고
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
      : [
          "임신확인서 또는 산모수첩 사본 등 임신 증빙 서류 (최초 신청 시 1회)",
        ],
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
 * - 일반병가: 연 60일 한도, 누계 6일 초과 시 의사 진단서 필수!
 * - 공무상병가: 연 180일 한도
 * - 병가 30일 이상 계속 사용 시 토·일·공휴일 포함(역일) 산입 규칙 자동 반영
 */
export function calculateSickOrOfficialLeave(
  input: SickOfficialInput,
  settings: CustomRuleSettings = DEFAULT_CUSTOM_RULE_SETTINGS
): LeaveCalcResult {
  const requestedDays = Math.max(1, input.requestedDays);
  const isOfficialLeave = input.subtype === "official_leave";
  const isOfficialSick = input.subtype === "official_sick";
  const isGeneralSick = input.subtype === "general_sick";

  const includeHolidaysForSick =
    !isOfficialLeave && requestedDays >= settings.sickHolidayIncludeThresholdDays;

  const span = includeHolidaysForSick
    ? computeCalendarDaysSpan(input.startDate, requestedDays, settings.extraHolidays)
    : computeBusinessDaysSpan(input.startDate, requestedDays, settings.extraHolidays);

  const usedSickDays = Math.max(0, input.usedSickDaysThisYear);
  const cumulativeSickDays = isGeneralSick ? usedSickDays + requestedDays : requestedDays;
  const annualLimit = isOfficialSick ? 180 : isGeneralSick ? 60 : null;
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
      title: `연간 법정 한도(${annualLimit}일) 초과`,
      detail: `누계 ${cumulativeSickDays}일이 연간 한도(${annualLimit}일)를 초과합니다. 잔여 연가 활용 또는 질병휴직 전환 여부를 교감·인사담당자와 협의하세요.`,
    });
  }

  const subtypeLabel = isGeneralSick
    ? "일반병가 (연 60일 한도)"
    : isOfficialSick
    ? "공무상병가 (연 180일 한도)"
    : `공가 (${input.officialLeaveReason || "법정 공가 사유"})`;

  const metrics: CalcMetric[] = [
    {
      label: isGeneralSick ? "연간 병가 누계" : "금회 적용 일수",
      value: isGeneralSick ? `${cumulativeSickDays}일 / 60일` : `${requestedDays}일`,
      emphasis: requiresMedicalCertificate || (annualLimit !== null && cumulativeSickDays > annualLimit) ? "danger" : "primary",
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
 * 통합 진입점: 선택된 복무 카테고리에 따라 결정론적 계산 실행
 */
export function runLeaveSimulation(
  input: LeaveSimulationInput,
  settings: CustomRuleSettings = DEFAULT_CUSTOM_RULE_SETTINGS
): LeaveCalcResult {
  switch (input.category) {
    case "annual":
      return calculateAnnualLeave(input.annual, settings);
    case "family_event":
      return calculateFamilyEventLeave(input.familyEvent, settings);
    case "maternity":
      return calculateMaternityLeave(input.maternity, settings);
    case "childcare_maternal_time":
      return calculateChildcareMaternalTime(input.childcareTime, settings);
    case "sick_official":
      return calculateSickOrOfficialLeave(input.sickOfficial, settings);
  }
}
