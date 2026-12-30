import type { LeaveSimulationInput } from "../../types/leaveCalc";

const HASH_PREFIX = "#s=";

function toBase64Url(json: string): string {
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(encoded: string): string {
  const padded = encoded.replace(/-/g, "+").replace(/_/g, "/") +
    "=".repeat((4 - (encoded.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Zero-PII 화이트리스트 직렬화:
 * - 오직 익명 복무 유형, 날짜, 숫자 조건만 URL 해시로 인코딩합니다.
 * - API 키, 사용자 자유 질의(customQuestion), 학교/개인 식별 정보는 절대 포함하지 않습니다.
 */
export function encodeAnonymousSharePayload(input: LeaveSimulationInput): string {
  const safePayload: Record<string, unknown> = {
    v: 3,
    employmentType: input.employmentType ?? "regular",
    contractProfile:
      input.employmentType === "contract" ? input.contractProfile : undefined,
    category: input.category,
  };

  switch (input.category) {
    case "annual":
      safePayload.annual = {
        serviceBracketId: input.annual.serviceBracketId,
        leaveOfAbsenceMonths: input.annual.leaveOfAbsenceMonths,
        usedDaysThisYear: input.annual.usedDaysThisYear,
        startDate: input.annual.startDate,
        requestedDays: input.annual.requestedDays,
        exemptAbsenceApplied: !!input.annual.exemptAbsenceApplied,
        isSchoolVacation: !!input.annual.isSchoolVacation,
        savedCarryoverDays: input.annual.savedCarryoverDays ?? 0,
        advanceBorrowDays: input.annual.advanceBorrowDays ?? 0,
      };
      break;
    case "family_event":
      safePayload.familyEvent = {
        eventCode: input.familyEvent.eventCode,
        startDate: input.familyEvent.startDate,
        remoteExtraDays: input.familyEvent.remoteExtraDays,
        spouseBirthSplitMode: !!input.familyEvent.spouseBirthSplitMode,
        spouseBirthDeliveryDate: input.familyEvent.spouseBirthDeliveryDate,
        spouseBirthSplits: input.familyEvent.spouseBirthSplits,
      };
      break;
    case "maternity":
      safePayload.maternity = {
        maternityType: input.maternity.maternityType,
        startDate: input.maternity.startDate,
        expectedDeliveryDate: input.maternity.expectedDeliveryDate,
      };
      break;
    case "childcare_maternal_time":
      safePayload.childcareTime = {
        subtype: input.childcareTime.subtype,
        startDate: input.childcareTime.startDate,
        requestedDays: input.childcareTime.requestedDays,
        dailyHours: input.childcareTime.dailyHours,
        usagePattern: input.childcareTime.usagePattern,
        childBirthYearMonth: input.childcareTime.childBirthYearMonth,
        usedChildcareMonths: input.childcareTime.usedChildcareMonths,
        pregnancyWeeks: input.childcareTime.pregnancyWeeks,
        concurrentCheck: input.childcareTime.concurrentCheck,
      };
      break;
    case "sick_official":
      safePayload.sickOfficial = {
        subtype: input.sickOfficial.subtype,
        startDate: input.sickOfficial.startDate,
        requestedDays: input.sickOfficial.requestedDays,
        usedSickDaysThisYear: input.sickOfficial.usedSickDaysThisYear,
        officialLeaveReason: input.sickOfficial.officialLeaveReason,
      };
      break;
    case "family_care":
      safePayload.familyCare = {
        startDate: input.familyCare.startDate,
        requestedDays: input.familyCare.requestedDays,
        usedPaidDaysThisYear: input.familyCare.usedPaidDaysThisYear,
        usedTotalDaysThisYear: input.familyCare.usedTotalDaysThisYear,
        childrenCount: input.familyCare.childrenCount,
        isSingleParentOrDisabledChild: input.familyCare.isSingleParentOrDisabledChild,
        careReason: input.familyCare.careReason,
      };
      break;
    case "special_maternal":
      safePayload.specialMaternal = {
        subtype: input.specialMaternal.subtype,
        startDate: input.specialMaternal.startDate,
        requestedDays: input.specialMaternal.requestedDays,
        usedPrenatalCheckupDays: input.specialMaternal.usedPrenatalCheckupDays,
        infertilityMethod: input.specialMaternal.infertilityMethod,
        miscarriageWeeks: input.specialMaternal.miscarriageWeeks,
      };
      break;
    case "article41_training":
      safePayload.article41 = {
        startDate: input.article41.startDate,
        requestedDays: input.article41.requestedDays,
        isVacationPeriod: input.article41.isVacationPeriod,
        trainingType: input.article41.trainingType,
        isOverseas: input.article41.isOverseas,
      };
      break;
    case "long_service":
      safePayload.longService = {
        bracket: input.longService.bracket,
        usedDaysInBracket: input.longService.usedDaysInBracket,
        startDate: input.longService.startDate,
        requestedDays: input.longService.requestedDays,
      };
      break;
  }

  return `${HASH_PREFIX}${toBase64Url(JSON.stringify(safePayload))}`;
}

export function buildAnonymousShareUrl(
  baseUrl: string,
  input: LeaveSimulationInput
): string {
  const cleanBase = baseUrl.split("#")[0];
  return `${cleanBase}${encodeAnonymousSharePayload(input)}`;
}

export function decodeAnonymousShareHash(
  hash: string,
  fallback: LeaveSimulationInput
): LeaveSimulationInput | null {
  if (!hash || !hash.startsWith(HASH_PREFIX)) return null;
  try {
    const raw = fromBase64Url(hash.slice(HASH_PREFIX.length));
    const parsed = JSON.parse(raw) as Partial<LeaveSimulationInput> & { v?: number };
    if (!parsed || typeof parsed.category !== "string") return null;

    return {
      ...fallback,
      employmentType: parsed.employmentType ?? fallback.employmentType,
      contractProfile: parsed.contractProfile
        ? { ...fallback.contractProfile, ...parsed.contractProfile }
        : fallback.contractProfile,
      category: parsed.category as LeaveSimulationInput["category"],
      annual: parsed.annual ? { ...fallback.annual, ...parsed.annual } : fallback.annual,
      familyEvent: parsed.familyEvent
        ? { ...fallback.familyEvent, ...parsed.familyEvent }
        : fallback.familyEvent,
      maternity: parsed.maternity
        ? { ...fallback.maternity, ...parsed.maternity }
        : fallback.maternity,
      childcareTime: parsed.childcareTime
        ? { ...fallback.childcareTime, ...parsed.childcareTime }
        : fallback.childcareTime,
      sickOfficial: parsed.sickOfficial
        ? { ...fallback.sickOfficial, ...parsed.sickOfficial }
        : fallback.sickOfficial,
      familyCare: parsed.familyCare
        ? { ...fallback.familyCare, ...parsed.familyCare }
        : fallback.familyCare,
      specialMaternal: parsed.specialMaternal
        ? { ...fallback.specialMaternal, ...parsed.specialMaternal }
        : fallback.specialMaternal,
      article41: parsed.article41
        ? { ...fallback.article41, ...parsed.article41 }
        : fallback.article41,
      longService: parsed.longService
        ? { ...fallback.longService, ...parsed.longService }
        : fallback.longService,
      customQuestion: "",
    };
  } catch {
    return null;
  }
}
