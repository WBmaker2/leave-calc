import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { DEFAULT_CUSTOM_RULE_SETTINGS } from "../constants/leaveRuleTables";
import { createInitialSimulationInput } from "../hooks/useLeaveSimulator";
import { calculateContractTeacherEntitlement } from "../services/calc/contractTeacherRules";
import {
  calculateLongServiceLeave,
  runLeaveSimulation,
} from "../services/calc/leaveRuleCalculator";
import {
  buildBatchCsvContent,
  buildBatchSummaryHwpxBytes,
} from "../services/export/batchReportExporter";

describe("Phase D~F 차세대 기능 (연도분할·장기재직·기간제·보수가이드·다건출력)", () => {
  it("12월 말~1월 초 연도 경계 연가를 연도별로 자동 분할하고 분리 상신 문구를 생성한다", () => {
    // 2026-12-29(화), 12-30(수), 12-31(목) -> 2026년 3일
    // 2027-01-01(금 신정 제외), 01-02(토), 01-03(일) -> 2027-01-04(월), 01-05(화) -> 2027년 2일
    const base = createInitialSimulationInput();
    const res = runLeaveSimulation({
      ...base,
      category: "annual",
      annual: {
        ...base.annual,
        startDate: "2026-12-29",
        requestedDays: 5,
        usedDaysThisYear: 5,
      },
    });

    expect(res.endDate).toBe("2027-01-05");
    expect(res.yearSplitBreakdown).toEqual([
      { year: 2026, startDate: "2026-12-29", endDate: "2026-12-31", appliedDays: 3 },
      { year: 2027, startDate: "2027-01-04", endDate: "2027-01-05", appliedDays: 2 },
    ]);
    expect(res.warnings.some((w) => w.title.includes("연도 경계"))).toBe(true);
    expect(res.offlineNeisDrafts.some((d) => d.label.includes("연도별 분리"))).toBe(true);
  });

  it("2029~2032년 확장 공휴일(대체공휴일 포함)을 적용하고 미등록 연도(2035)에는 경고를 띄운다", () => {
    const base = createInitialSimulationInput();
    // 2029-09-21(금 추석연휴)~09-24(월 추석대체공휴일) -> 2029-09-20(목) 시작 2일 경조사 -> 09-20(목), 09-25(화)
    const res2029 = runLeaveSimulation({
      ...base,
      category: "family_event",
      familyEvent: {
        ...base.familyEvent,
        eventCode: "grandparents_death", // 3일 -> 09-20, 09-25, 09-26
        startDate: "2029-09-20",
        remoteExtraDays: 0,
      },
    });
    expect(res2029.endDate).toBe("2029-09-26");
    expect(res2029.holidaysInRange.map((h) => h.date)).toContain("2029-09-24");

    const res2035 = runLeaveSimulation({
      ...base,
      category: "annual",
      annual: { ...base.annual, startDate: "2035-05-01", requestedDays: 2 },
    });
    expect(res2035.warnings.some((w) => w.title.includes("공휴일 미등록 연도"))).toBe(true);
  });

  it("장기재직휴가(10년↑ 5일 / 20년↑ 7일) 및 연가 저축 이월·당겨쓰기를 정확히 계산한다", () => {
    const ls = calculateLongServiceLeave({
      bracket: "over_20y",
      usedDaysInBracket: 2,
      startDate: "2026-08-10",
      requestedDays: 5,
    });
    expect(ls.appliedDays).toBe(5);
    expect(ls.endDate).toBe("2026-08-14");
    expect(ls.warnings.some((w) => w.level === "critical")).toBe(false);

    const lsOver = calculateLongServiceLeave({
      bracket: "10y_to_20y",
      usedDaysInBracket: 3,
      startDate: "2026-08-10",
      requestedDays: 4,
    });
    expect(lsOver.warnings.some((w) => w.level === "critical")).toBe(true);

    const base = createInitialSimulationInput();
    const withCarryover = runLeaveSimulation({
      ...base,
      category: "annual",
      annual: {
        ...base.annual,
        serviceBracketId: "over_6y", // 21일
        leaveOfAbsenceMonths: 0,
        savedCarryoverDays: 5,
        advanceBorrowDays: 2,
        usedDaysThisYear: 0,
        requestedDays: 3,
      },
    });
    expect(withCarryover.entitledAnnualDays).toBe(28);
    expect(withCarryover.remainingAnnualDays).toBe(25);
  });

  it("기간제교사(계약제 교원) 계약기간별 연차·유급병가 한도 및 보수·수당 영향 가이드를 계산한다", () => {
    const sixMonths = calculateContractTeacherEntitlement(
      { contractMonths: 6, isContinuousOneYearOrMore: false },
      DEFAULT_CUSTOM_RULE_SETTINGS
    );
    expect(sixMonths.annualDays).toBe(6);
    expect(sixMonths.paidSickLimitDays).toBe(30);

    const oneYear = calculateContractTeacherEntitlement(
      { contractMonths: 12, isContinuousOneYearOrMore: true },
      DEFAULT_CUSTOM_RULE_SETTINGS
    );
    expect(oneYear.annualDays).toBe(15);
    expect(oneYear.paidSickLimitDays).toBe(60);

    const base = createInitialSimulationInput();
    const contractAnnual = runLeaveSimulation({
      ...base,
      employmentType: "contract",
      contractProfile: { contractMonths: 6, isContinuousOneYearOrMore: false },
      category: "annual",
      annual: { ...base.annual, usedDaysThisYear: 2, requestedDays: 2 },
    });
    expect(contractAnnual.entitledAnnualDays).toBe(6);
    expect(contractAnnual.remainingAnnualDays).toBe(2);
    expect(contractAnnual.payImpactGuide?.payStatus).toBe("전액 유급");

    // 무급 가족돌봄휴가 보수 영향 확인
    const unpaidCare = runLeaveSimulation({
      ...base,
      category: "family_care",
      familyCare: {
        startDate: "2026-05-18",
        requestedDays: 2,
        usedPaidDaysThisYear: 0,
        usedTotalDaysThisYear: 0,
        childrenCount: 1,
        isSingleParentOrDisabledChild: false,
        careReason: "family_care",
      },
    });
    expect(unpaidCare.payImpactGuide?.payStatus).toBe("무급(일할 감액)");
  });

  it("다건 통합 보고서(UTF-8 BOM CSV 및 통합 HWPX)를 표준 규격에 맞게 생성한다", async () => {
    const rows = [
      {
        categoryLabel: "연가",
        subtypeLabel: "6년 이상",
        startDate: "2026-05-11",
        endDate: "2026-05-13",
        appliedDays: 3,
        note: "토·일·공휴일 제외",
      },
      {
        categoryLabel: "장기재직휴가",
        subtypeLabel: "재직 20년 이상 (7일)",
        startDate: "2026-08-10",
        endDate: "2026-08-14",
        appliedDays: 5,
        note: "2025.7 신설",
      },
    ];

    const csv = buildBatchCsvContent(rows);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("장기재직휴가");

    const bytes = await buildBatchSummaryHwpxBytes({
      title: "2026년 교무실 복무 일괄 검토표",
      regionName: DEFAULT_CUSTOM_RULE_SETTINGS.regionName,
      rows,
      generatedAtIso: "2026-08-01T09:00:00.000Z",
    });

    // mimetype 최우선 무압축(STORE, method=0) 바이트 헤더 검증
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    expect(view.getUint16(8, true)).toBe(0);
    const firstFileName = new TextDecoder().decode(bytes.slice(30, 38));
    expect(firstFileName).toBe("mimetype");

    const zip = await JSZip.loadAsync(bytes);
    const secXml = await zip.file("Contents/section0.xml")!.async("string");
    expect(secXml).toContain("2026년 교무실 복무 일괄 검토표");
    expect(secXml).toContain("장기재직휴가");
  });
});
