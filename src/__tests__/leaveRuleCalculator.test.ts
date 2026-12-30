import { describe, expect, it } from "vitest";
import { DEFAULT_CUSTOM_RULE_SETTINGS } from "../constants/leaveRuleTables";
import {
  calculateAnnualLeave,
  calculateArticle41Training,
  calculateChildcareMaternalTime,
  calculateFamilyCareLeave,
  calculateFamilyEventLeave,
  calculateMaternityLeave,
  calculateSickOrOfficialLeave,
  calculateSpecialMaternalLeave,
} from "../services/calc/leaveRuleCalculator";
import { buildLeaveIcsContent } from "../services/export/leaveIcsExporter";
import { sanitizeZeroPiiText } from "../services/gemini/geminiClient";

describe("leaveRuleCalculator (Layer 1 100% 로컬 결정론적 복무 계산기)", () => {
  it("재직기간별 기본 연가 및 휴직 월할 비례 연가를 정확히 산정한다", () => {
    // 6년 이상(21일), 휴직 5개월 복직: (12-5)/12 * 21 = 12.25 -> 반올림 12일
    const proRated5m = calculateAnnualLeave({
      serviceBracketId: "over_6y",
      leaveOfAbsenceMonths: 5,
      usedDaysThisYear: 0,
      startDate: "2026-09-01",
      requestedDays: 3,
    });
    expect(proRated5m.entitledAnnualDays).toBe(12);
    expect(proRated5m.remainingAnnualDays).toBe(9);
    expect(proRated5m.endDate).toBe("2026-09-03");

    // 6년 이상(21일), 휴직 6개월 복직: (12-6)/12 * 21 = 10.5 -> 반올림 11일
    const proRated6m = calculateAnnualLeave({
      serviceBracketId: "over_6y",
      leaveOfAbsenceMonths: 6,
      usedDaysThisYear: 10,
      startDate: "2026-09-01",
      requestedDays: 3,
    });
    expect(proRated6m.entitledAnnualDays).toBe(11);
    expect(proRated6m.remainingAnnualDays).toBe(-2);
    expect(proRated6m.warnings.some((w) => w.level === "critical")).toBe(true);

    // 1년 미만 신규 교사: 기본 11일
    const rookie = calculateAnnualLeave({
      serviceBracketId: "under_1y",
      leaveOfAbsenceMonths: 0,
      usedDaysThisYear: 1,
      startDate: "2026-04-06",
      requestedDays: 2,
    });
    expect(rookie.entitledAnnualDays).toBe(11);
    expect(rookie.remainingAnnualDays).toBe(8);
  });

  it("금요일 발생 5일 경조사 휴가가 토·일·대체공휴일을 정확히 건너뛰어 종료일을 산출한다", () => {
    // 2026-02-27(금, 1일차) -> 02-28(토 제외) -> 03-01(일/삼일절 제외) -> 03-02(월 대체공휴일 제외)
    // -> 03-03(화, 2일차) -> 03-04(수, 3일차) -> 03-05(목, 4일차) -> 03-06(금, 5일차)
    // -> 복귀일: 2026-03-09(월)
    const result = calculateFamilyEventLeave({
      eventCode: "spouse_or_parents_death", // 5일
      startDate: "2026-02-27",
      remoteExtraDays: 0,
    });

    expect(result.appliedDays).toBe(5);
    expect(result.startDate).toBe("2026-02-27");
    expect(result.endDate).toBe("2026-03-06");
    expect(result.returnToWorkDate).toBe("2026-03-09");
    expect(result.holidaysInRange.map((h) => h.date)).toContain("2026-03-02");
    expect(result.holidaysInRange.every((h) => h.counted === false)).toBe(true);
  });

  it("경조사 휴가에 사용자 지정 학교 휴업일과 원격지 가산일수를 반영한다", () => {
    // 조부모상 3일 + 원격지 1일 = 4일, 2026-04-09(목) 시작, 2026-04-10(금) 학교 개교기념일 제외
    // 적용일: 04-09(목), 04-13(월), 04-14(화), 04-15(수) -> 종료일 2026-04-15
    const result = calculateFamilyEventLeave(
      {
        eventCode: "grandparents_death",
        startDate: "2026-04-09",
        remoteExtraDays: 1,
      },
      {
        ...DEFAULT_CUSTOM_RULE_SETTINGS,
        extraHolidays: ["2026-04-10"],
      }
    );

    expect(result.appliedDays).toBe(4);
    expect(result.endDate).toBe("2026-04-15");
    expect(result.holidaysInRange).toEqual([
      { date: "2026-04-10", name: "학교 지정 휴업일", counted: false },
    ]);
  });

  it("출산전후휴가 90일(단태아)·120일(다태아)을 공휴일 포함 연속 역일로 정확히 계산하고 출산 후 최소일을 검증한다", () => {
    // 2026-05-01부터 연속 역일 90일 -> 5월(31) + 6월(30) = 61일 -> 7월 29일까지 90일
    const single = calculateMaternityLeave({
      maternityType: "single",
      startDate: "2026-05-01",
      expectedDeliveryDate: "2026-06-10",
    });

    expect(single.appliedDays).toBe(90);
    expect(single.calendarSpanDays).toBe(90);
    expect(single.endDate).toBe("2026-07-29");
    expect(single.holidayRuleMode).toBe("included");
    // 2026-05-05 어린이날 등 공휴일이 산입(counted: true)되어야 함
    expect(single.holidaysInRange.some((h) => h.date === "2026-05-05" && h.counted)).toBe(true);
    expect(single.postDeliveryDays).toBe(49); // 06-10 익일부터 07-29까지 49일 >= 45일
    expect(single.warnings.some((w) => w.level === "critical")).toBe(false);

    // 다태아 120일인데 출산 예정일을 너무 늦게 잡아 출산 후 60일 미달 시 critical 경고 발생
    const twinsInsufficient = calculateMaternityLeave({
      maternityType: "multiple",
      startDate: "2026-05-01",
      expectedDeliveryDate: "2026-07-15",
    });
    expect(twinsInsufficient.appliedDays).toBe(120);
    expect(twinsInsufficient.endDate).toBe("2026-08-28"); // 31+30+31+28 = 120일
    expect((twinsInsufficient.postDeliveryDays ?? 0) < 60).toBe(true);
    expect(twinsInsufficient.warnings.some((w) => w.level === "critical")).toBe(true);
  });

  it("일반병가 연 누계 6일 이내는 진단서 불요, 7일째(초과)에는 의사 진단서 필수 경고를 띄운다", () => {
    const withinSix = calculateSickOrOfficialLeave({
      subtype: "general_sick",
      startDate: "2026-05-11",
      requestedDays: 2,
      usedSickDaysThisYear: 4, // 누계 6일
    });
    expect(withinSix.requiresMedicalCertificate).toBe(false);
    expect(withinSix.warnings.some((w) => w.title.includes("의사 진단서 제출 필수"))).toBe(false);

    const overSix = calculateSickOrOfficialLeave({
      subtype: "general_sick",
      startDate: "2026-05-11",
      requestedDays: 2,
      usedSickDaysThisYear: 5, // 누계 7일!
    });
    expect(overSix.requiresMedicalCertificate).toBe(true);
    expect(overSix.warnings.some((w) => w.level === "critical" && w.title.includes("의사 진단서"))).toBe(true);

    // 30일 이상 계속 병가는 공휴일·주말 포함 역일 산입으로 전환
    const longSick = calculateSickOrOfficialLeave({
      subtype: "general_sick",
      startDate: "2026-05-01",
      requestedDays: 30,
      usedSickDaysThisYear: 0,
    });
    expect(longSick.holidayRuleMode).toBe("conditional_included");
    expect(longSick.endDate).toBe("2026-05-30");
  });

  it("육아시간 사용일 초과근무 병행 체크 시 critical 경고를 발생시킨다", () => {
    const result = calculateChildcareMaternalTime({
      subtype: "childcare",
      startDate: "2026-04-06",
      requestedDays: 5,
      dailyHours: 2,
      usagePattern: "early_leave",
      childBirthYearMonth: "2021-05",
      usedChildcareMonths: 10,
      concurrentCheck: "overtime",
    });

    expect(result.appliedDays).toBe(5);
    expect(result.endDate).toBe("2026-04-10");
    expect(
      result.warnings.some(
        (w) => w.level === "critical" && w.title.includes("시간외근무")
      )
    ).toBe(true);
  });

  it("ICS 출력이 RFC 5545 종일 일정(배타적 DTEND) 규격을 준수하고 Zero-PII 마스킹이 동작한다", () => {
    const calc = calculateFamilyEventLeave({
      eventCode: "grandparents_death",
      startDate: "2026-04-06",
      remoteExtraDays: 0,
    });
    const ics = buildLeaveIcsContent(calc, new Date("2026-04-01T00:00:00Z"));
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("DTSTART;VALUE=DATE:20260406");
    // 종료일 2026-04-08의 익일인 2026-04-09가 DTEND여야 함
    expect(ics).toContain("DTEND;VALUE=DATE:20260409");
    expect(ics).toContain("END:VCALENDAR");

    const pii = sanitizeZeroPiiText(
      "연락처 010-1234-5678, 메일 teacher@school.kr, 주민번호 900101-1234567 문의"
    );
    expect(pii.redactedCount).toBe(3);
    expect(pii.sanitized).not.toContain("010-1234-5678");
    expect(pii.sanitized).not.toContain("teacher@school.kr");
    expect(pii.sanitized).not.toContain("900101-1234567");
  });

  it("연가 법령상 산입 특례(육아휴직 등) 적용 시 비례 차감이 면제된다", () => {
    const exempt = calculateAnnualLeave({
      serviceBracketId: "over_6y",
      leaveOfAbsenceMonths: 5,
      exemptAbsenceApplied: true,
      isSchoolVacation: true,
      usedDaysThisYear: 0,
      startDate: "2026-09-01",
      requestedDays: 3,
    });
    expect(exempt.entitledAnnualDays).toBe(21);
    expect(exempt.remainingAnnualDays).toBe(18);
  });

  it("배우자 출산휴가 분할 사용(120일 내 최대 3회) 및 120일 기한 초과 경고를 검증한다", () => {
    const okSplit = calculateFamilyEventLeave({
      eventCode: "spouse_birth",
      startDate: "2026-04-06",
      remoteExtraDays: 0,
      spouseBirthSplitMode: true,
      spouseBirthDeliveryDate: "2026-04-05",
      spouseBirthSplits: [
        { id: "s1", startDate: "2026-04-06", days: 10 },
        { id: "s2", startDate: "2026-05-11", days: 10 },
      ],
    });
    expect(okSplit.appliedDays).toBe(20);
    expect(okSplit.warnings.some((w) => w.level === "critical")).toBe(false);

    // 출산일(2026-04-05) + 120일 = 2026-08-03 초과 시 critical 경고
    const lateSplit = calculateFamilyEventLeave({
      eventCode: "spouse_birth",
      startDate: "2026-04-06",
      remoteExtraDays: 0,
      spouseBirthSplitMode: true,
      spouseBirthDeliveryDate: "2026-04-05",
      spouseBirthSplits: [
        { id: "s1", startDate: "2026-04-06", days: 10 },
        { id: "s2", startDate: "2026-08-10", days: 10 },
      ],
    });
    expect(
      lateSplit.warnings.some(
        (w) => w.level === "critical" && w.title.includes("120일 기한")
      )
    ).toBe(true);
  });

  it("가족돌봄휴가(다자녀 유급 3일 + 무급 혼합), 임신검진/난임/유산휴가, 제41조 연수를 정확히 계산한다", () => {
    // 자녀 2명, 학교 행사 사유 4일 신청 -> 유급 3일 + 무급 1일
    const care = calculateFamilyCareLeave({
      startDate: "2026-05-18",
      requestedDays: 4,
      usedPaidDaysThisYear: 0,
      usedTotalDaysThisYear: 0,
      childrenCount: 2,
      isSingleParentOrDisabledChild: false,
      careReason: "child_school_event",
    });
    expect(care.paidFamilyCareDays).toBe(3);
    expect(care.unpaidFamilyCareDays).toBe(1);
    expect(care.warnings.some((w) => w.level === "warning")).toBe(true);

    // 유산·사산휴가 임신 14주 -> 역일 10일
    const miscarriage = calculateSpecialMaternalLeave({
      subtype: "miscarriage",
      startDate: "2026-06-01",
      requestedDays: 1,
      usedPrenatalCheckupDays: 0,
      infertilityMethod: "ivf_fresh",
      miscarriageWeeks: 14,
    });
    expect(miscarriage.appliedDays).toBe(10);
    expect(miscarriage.holidayRuleMode).toBe("included");
    expect(miscarriage.endDate).toBe("2026-06-10");

    // 제41조 연수: 수업일 신청 시 critical 경고
    const a41Invalid = calculateArticle41Training({
      startDate: "2026-05-11",
      requestedDays: 3,
      isVacationPeriod: false,
      trainingType: "self_research",
      isOverseas: true,
    });
    expect(a41Invalid.warnings.some((w) => w.level === "critical")).toBe(true);
    expect(a41Invalid.warnings.some((w) => w.level === "warning")).toBe(true);
  });
});
