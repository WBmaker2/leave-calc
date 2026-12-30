import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { DEFAULT_CUSTOM_RULE_SETTINGS } from "../constants/leaveRuleTables";
import { calculateFamilyEventLeave } from "../services/calc/leaveRuleCalculator";
import {
  buildLeaveConfirmHwpxBytes,
  HWPX_MIMETYPE,
} from "../services/export/leaveConfirmHwpxBuilder";
import type { CombinedAiAuditResult } from "../types/leaveCalc";

describe("leaveConfirmHwpxBuilder (.hwpx OWPML ZIP 구조 및 XML 유효성 검증)", () => {
  it("mimetype 엔트리가 ZIP 최우선·무압축(STORE, method=0)으로 배치되고 필수 OWPML XML과 인용 표가 포함된다", async () => {
    const calcResult = calculateFamilyEventLeave({
      eventCode: "spouse_or_parents_death",
      startDate: "2026-02-27",
      remoteExtraDays: 0,
    });

    const mockAudit: CombinedAiAuditResult = {
      generatedAt: "2026-02-26T09:00:00.000Z",
      modelUsed: "gemini-3.5-flash-lite",
      stage1: {
        foundInManual: true,
        manualSummary: "국가공무원 복무규정 제20조에 따라 경조사 휴가는 토·공휴일을 산입하지 않습니다.",
        concurrentRuleStatus: "not_applicable",
        concurrentRuleReason: "단독 경조사 특별휴가 적용",
        regionalDiffNote: "시도교육청 지침에서도 교육부 표준과 동일하게 토·공휴일 제외를 적용합니다.",
        excerpts: [
          {
            articleOrPage: "제20조 / p.31",
            heading: "경조사 특별휴가 공휴일 제외 기준",
            quote: "경조사 휴가 기간 중 토요일 & 공휴일은 그 휴가일수에 산입하지 아니한다 <예외 없음>.",
            relevanceNote: "삼일절 대체공휴일(3/2) 자동 제외 적용",
            sourceScope: "교육부 표준",
          },
        ],
        manualRequiredDocuments: ["사망진단서", "가족관계증명서"],
        fileCitations: [
          {
            fileName: "2026_교원복무업무처리요령.pdf",
            pageNumber: 31,
            sourceExcerpt: "경조사 휴가 기간 중 토요일과 공휴일은 휴가일수에서 제외",
          },
        ],
      },
      stage2: {
        verificationStatus: "matched",
        crossCheckSummary: "로컬 계산(5근무일, 종료 2026-03-06)과 Python 검산이 100% 일치합니다.",
        computedDaysVerified: 5,
        computedEndDateVerified: "2026-03-06",
        codeExecutionSummary: "business_days=5, excluded=[2026-02-28, 2026-03-01, 2026-03-02]",
        neisDrafts: [
          {
            style: "표준 간결형",
            reasonText: "경조사 특별휴가 신청 (2026.02.27~2026.03.06, 5일 / 토·공휴일 제외)",
          },
          {
            style: "상세 확인형",
            reasonText: "경조사 특별휴가 5일 신청합니다. 증빙서류는 복귀 후 제출 예정입니다.",
          },
        ],
        finalChecklist: [
          { item: "사망진단서 또는 부고장", required: true, note: "복귀 후 제출 가능" },
          { item: "가족관계증명서", required: true, note: "관계 확인용" },
        ],
        cautionNotes: ["최종 상신 전 교감·복무담당자 확인 필수"],
      },
    };

    const bytes = await buildLeaveConfirmHwpxBytes({
      calcResult,
      settings: DEFAULT_CUSTOM_RULE_SETTINGS,
      aiAudit: mockAudit,
      classCoverages: [
        {
          id: "cov-1",
          date: "2026-02-27",
          period: "2교시",
          classCode: "3-2 국어",
          method: "colleague_swap",
          planNote: "익주 목요일 4교시 교체 예정",
        },
      ],
      generatedAtIso: "2026-02-26T09:00:00.000Z",
    });

    // 1. ZIP 로컬 파일 헤더 바이트 레벨 직접 검증:
    //    - 시그니처: PK\x03\x04
    //    - offset 8..9: compression method === 0 (STORE 무압축)
    //    - offset 26..27: file name length === 8 ("mimetype")
    //    - offset 30..37: "mimetype"
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    expect(view.getUint32(0, true)).toBe(0x04034b50); // PK\x03\x04
    const compressionMethod = view.getUint16(8, true);
    expect(compressionMethod).toBe(0); // STORE (무압축)
    const fileNameLen = view.getUint16(26, true);
    expect(fileNameLen).toBe(8);
    const firstFileName = new TextDecoder().decode(bytes.slice(30, 30 + fileNameLen));
    expect(firstFileName).toBe("mimetype");

    // 2. JSZip으로 압축 해제 및 필수 OWPML 파일 존재 확인
    const zip = await JSZip.loadAsync(bytes);
    const requiredEntries = [
      "mimetype",
      "version.xml",
      "settings.xml",
      "META-INF/container.xml",
      "META-INF/manifest.xml",
      "Contents/content.hpf",
      "Contents/header.xml",
      "Contents/section0.xml",
      "Preview/PrvText.txt",
    ];
    for (const entry of requiredEntries) {
      expect(zip.file(entry), `${entry} 파일이 누락되었습니다`).not.toBeNull();
    }

    const mimeContent = await zip.file("mimetype")!.async("string");
    expect(mimeContent).toBe(HWPX_MIMETYPE);

    // 3. section0.xml 내용 및 XML 이스케이프/표 구조 검증
    const sectionXml = await zip.file("Contents/section0.xml")!.async("string");
    expect(sectionXml.startsWith('<?xml version="1.0" encoding="UTF-8"')).toBe(true);
    // 4개의 핵심 표(<hp:tbl>) 존재 확인 (요약표, 원문 조항 인용표, 증빙/나이스 사유표, 수업 결·보강 계획 표)
    const tableMatches = sectionXml.match(/<hp:tbl\b/g) ?? [];
    expect(tableMatches.length).toBe(4);
    expect(sectionXml).toContain("4. 수업 결·보강 계획");
    expect(sectionXml).toContain("3-2 국어");
    expect(sectionXml).toContain("교육부 vs 시도/학교");

    // A4 공문 여백(59528 x 84188, 좌우/위 5669, 아래 2835) 확인
    expect(sectionXml).toContain('width="59528" height="84188"');
    expect(sectionXml).toContain('left="5669" right="5669" top="5669" bottom="2835"');

    // XML 특수문자(&, <, >)가 깨지지 않고 안전하게 이스케이프 되었는지 확인
    expect(sectionXml).toContain("토요일 &amp; 공휴일은");
    expect(sectionXml).toContain("&lt;예외 없음&gt;");
    expect(sectionXml).toContain("2026_교원복무업무처리요령.pdf p.31");

    // 모든 열린 <hp:tbl>, <hp:tr>, <hp:tc>, <hp:p> 태그의 닫힘 쌍 개수 일치 확인
    for (const tag of ["hp:tbl", "hp:tr", "hp:tc", "hp:p", "hp:run"]) {
      const openCount = (sectionXml.match(new RegExp(`<${tag}\\b`, "g")) ?? []).length;
      const closeCount = (sectionXml.match(new RegExp(`</${tag}>`, "g")) ?? []).length;
      expect(openCount, `<${tag}> 열림/닫힘 불일치`).toBe(closeCount);
      expect(openCount).toBeGreaterThan(0);
    }
  });
});
