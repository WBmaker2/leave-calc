import { formatKoreanDate } from "../../calc/leaveRuleCalculator";
import type {
  ClassCoverageEntry,
  CombinedAiAuditResult,
  CustomRuleSettings,
  LeaveCalcResult,
} from "../../../types/leaveCalc";
import { escapeXml } from "./contentHpf";

interface HwpxTableRow {
  cells: Array<{
    text: string;
    isHeader?: boolean;
  }>;
}

let paraIdSeq = 100;
let tblIdSeq = 2000000;

function nextParaId(): string {
  paraIdSeq += 1;
  return String(paraIdSeq);
}

function nextTblId(): string {
  tblIdSeq += 1;
  return String(tblIdSeq);
}

function buildParagraph(text: string, paraPrIDRef = 0, charPrIDRef = 0): string {
  return `  <hp:p id="${nextParaId()}" paraPrIDRef="${paraPrIDRef}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="${charPrIDRef}">
      <hp:t>${escapeXml(text)}</hp:t>
    </hp:run>
  </hp:p>`;
}

/**
 * A4 본문 폭: 59528 - 좌(5669) - 우(5669) = 48190 HWPUNIT
 */
const CONTENT_WIDTH = 48190;

function buildTableParagraph(colWidths: number[], rows: HwpxTableRow[]): string {
  const rowCnt = rows.length;
  const colCnt = colWidths.length;
  const tblId = nextTblId();

  const trXml = rows
    .map((row, rowIdx) => {
      const tcXml = row.cells
        .map((cell, colIdx) => {
          const width = colWidths[colIdx] ?? Math.floor(CONTENT_WIDTH / colCnt);
          const borderFillIDRef = cell.isHeader ? 3 : 2;
          const charPrIDRef = cell.isHeader ? 3 : 0;
          const lines = cell.text.split("\n");
          const cellParas = lines
            .map(
              (line) => `          <hp:p id="${nextParaId()}" paraPrIDRef="3" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
            <hp:run charPrIDRef="${charPrIDRef}">
              <hp:t>${escapeXml(line)}</hp:t>
            </hp:run>
          </hp:p>`
            )
            .join("\n");

          return `      <hp:tc name="" header="${cell.isHeader ? 1 : 0}" hasMargin="1" protect="0" editable="0" dirty="0" borderFillIDRef="${borderFillIDRef}">
        <hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">
${cellParas}
        </hp:subList>
        <hp:cellAddr colAddr="${colIdx}" rowAddr="${rowIdx}"/>
        <hp:cellSpan colSpan="1" rowSpan="1"/>
        <hp:cellSz width="${width}" height="2400"/>
        <hp:cellMargin left="220" right="220" top="140" bottom="140"/>
      </hp:tc>`;
        })
        .join("\n");

      return `    <hp:tr>\n${tcXml}\n    </hp:tr>`;
    })
    .join("\n");

  return `  <hp:p id="${nextParaId()}" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="0">
      <hp:tbl id="${tblId}" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="1" rowCnt="${rowCnt}" colCnt="${colCnt}" cellSpacing="0" borderFillIDRef="2" noAdjust="0">
        <hp:sz width="${CONTENT_WIDTH}" widthRelTo="ABSOLUTE" height="${rowCnt * 2400}" heightRelTo="ABSOLUTE" protect="0"/>
        <hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>
        <hp:outMargin left="0" right="0" top="120" bottom="240"/>
        <hp:inMargin left="200" right="200" top="120" bottom="120"/>
${trXml}
      </hp:tbl>
    </hp:run>
  </hp:p>`;
}

export interface LeaveConfirmDocumentPayload {
  calcResult: LeaveCalcResult;
  settings: CustomRuleSettings;
  aiAudit?: CombinedAiAuditResult | null;
  classCoverages?: ClassCoverageEntry[];
  generatedAtIso: string;
}

const COVERAGE_METHOD_LABELS: Record<ClassCoverageEntry["method"], string> = {
  self_makeup: "자체 보강",
  colleague_swap: "수업 교체",
  substitute_teacher: "보결·강사",
  self_study: "자율·대체과제",
};

export function buildLeaveSectionXml(payload: LeaveConfirmDocumentPayload): string {
  paraIdSeq = 100;
  tblIdSeq = 2000000;

  const { calcResult, settings, aiAudit, classCoverages = [], generatedAtIso } = payload;
  const generatedDate = generatedAtIso.slice(0, 10);

  const holidaySummaryText =
    calcResult.holidaysInRange.length > 0
      ? calcResult.holidaysInRange
          .map((h) => `${h.date} ${h.name}(${h.counted ? "산입" : "제외"})`)
          .join(", ")
      : `법정 공휴일 없음 (주말 ${calcResult.weekendDaysCount}일 ${
          calcResult.holidayRuleMode === "included" ||
          calcResult.holidayRuleMode === "conditional_included"
            ? "산입"
            : "제외"
        })`;

  // ① 복무 산정 결과 요약 표
  const summaryRows: HwpxTableRow[] = [
    {
      cells: [
        { text: "검토 항목", isHeader: true },
        { text: "산정 결과 및 적용 기준", isHeader: true },
      ],
    },
    {
      cells: [
        { text: "복무 유형", isHeader: true },
        { text: `${calcResult.categoryLabel} (${calcResult.subtypeLabel})` },
      ],
    },
    {
      cells: [
        { text: "적용 기간", isHeader: true },
        {
          text: `${formatKoreanDate(calcResult.startDate)} ~ ${formatKoreanDate(
            calcResult.endDate
          )} (출근 복귀 예정일: ${formatKoreanDate(calcResult.returnToWorkDate)})`,
        },
      ],
    },
    {
      cells: [
        { text: "적용 일수 / 경과", isHeader: true },
        {
          text: `법정 적용 ${calcResult.appliedDays}일 (달력 경과 ${calcResult.calendarSpanDays}일)`,
        },
      ],
    },
    {
      cells: [
        { text: "토·공휴일 산입 규칙", isHeader: true },
        { text: `${calcResult.holidayRuleLabel}\n${holidaySummaryText}` },
      ],
    },
    {
      cells: [
        { text: "산정 근거 및 공식", isHeader: true },
        { text: calcResult.formulaBreakdown.join("\n") },
      ],
    },
    {
      cells: [
        { text: "적용 기준 프로필", isHeader: true },
        { text: `${settings.regionName} (검토일: ${generatedDate})` },
      ],
    },
  ];

  // ② 「교원 복무업무 처리요령」 원문 조항 인용 표
  const citationRows: HwpxTableRow[] = [
    {
      cells: [
        { text: "조항 / 출처 페이지", isHeader: true },
        { text: "원문 발췌 및 실무 적용 해석", isHeader: true },
      ],
    },
  ];

  if (aiAudit && aiAudit.stage1.excerpts.length > 0) {
    for (const excerpt of aiAudit.stage1.excerpts) {
      citationRows.push({
        cells: [
          {
            text: `${excerpt.sourceScope ? `[${excerpt.sourceScope}]\n` : ""}${excerpt.articleOrPage}\n${excerpt.heading}`,
          },
          {
            text: `「${excerpt.quote}」\n▶ 적용 해석: ${excerpt.relevanceNote}`,
          },
        ],
      });
    }
    if (aiAudit.stage1.regionalDiffNote) {
      citationRows.push({
        cells: [
          { text: "교육부 vs 시도/학교\n규정 차이 비교", isHeader: true },
          { text: aiAudit.stage1.regionalDiffNote },
        ],
      });
    }
    if (aiAudit.stage1.fileCitations.length > 0) {
      citationRows.push({
        cells: [
          { text: "PDF 원문 색인 출처\n(file_citation)", isHeader: true },
          {
            text: aiAudit.stage1.fileCitations
              .map(
                (c, i) =>
                  `[${i + 1}] ${c.fileName}${c.pageNumber ? ` p.${c.pageNumber}` : ""}${
                    c.sourceExcerpt ? ` — ${c.sourceExcerpt.slice(0, 120)}` : ""
                  }`
              )
              .join("\n"),
          },
        ],
      });
    }
  } else {
    citationRows.push({
      cells: [
        { text: "로컬 법령 기준\n(오프라인 산정)" },
        {
          text:
            aiAudit?.stage1.manualSummary ||
            "「국가공무원 복무규정」 및 교육부 「교원 복무업무 처리요령」 표준 계산 규칙으로 산정되었습니다. 소속 시도교육청 복무요령 PDF를 서고에 색인한 뒤 '복무요령 근거 확인'을 실행하면 원문 조항과 페이지 출처가 이 표에 자동 수록됩니다.",
        },
      ],
    });
  }

  // ③ 필수 증빙 체크리스트 및 나이스 상신 사유 예시
  const drafts =
    aiAudit && aiAudit.stage2.neisDrafts.length > 0
      ? aiAudit.stage2.neisDrafts.map((d) => ({ label: d.style, text: d.reasonText }))
      : calcResult.offlineNeisDrafts;

  const checklistItems =
    aiAudit && aiAudit.stage2.finalChecklist.length > 0
      ? aiAudit.stage2.finalChecklist.map(
          (c) => `[${c.required ? "필수" : "권장"}] ${c.item}${c.note ? ` — ${c.note}` : ""}`
        )
      : calcResult.requiredDocuments.map((doc) => `[필수/확인] ${doc}`);

  const checklistAndDraftRows: HwpxTableRow[] = [
    {
      cells: [
        { text: "구분", isHeader: true },
        { text: "세부 내용", isHeader: true },
      ],
    },
    {
      cells: [
        { text: "필수 증빙 체크리스트", isHeader: true },
        { text: checklistItems.map((item) => `□ ${item}`).join("\n") },
      ],
    },
    ...drafts.map((d) => ({
      cells: [
        { text: `나이스 상신 사유\n(${d.label})`, isHeader: true },
        { text: d.text },
      ],
    })),
  ];

  if (aiAudit?.stage2.crossCheckSummary) {
    checklistAndDraftRows.push({
      cells: [
        { text: "AI 코드 실행 검산", isHeader: true },
        {
          text: `${aiAudit.stage2.crossCheckSummary}\n(${aiAudit.stage2.codeExecutionSummary})`,
        },
      ],
    });
  }

  const warningBlocks =
    calcResult.warnings.length > 0
      ? calcResult.warnings
          .map((w) => buildParagraph(`※ [${w.title}] ${w.detail}`, 0, 4))
          .join("\n")
      : "";

  // ④ 수업 결·보강 계획 표 (입력된 항목이 있을 때 자동 수록)
  const coverageBlocks: string[] = [];
  if (classCoverages.length > 0) {
    const coverageRows: HwpxTableRow[] = [
      {
        cells: [
          { text: "일자 / 교시", isHeader: true },
          { text: "학급·과목(익명)", isHeader: true },
          { text: "조치 유형", isHeader: true },
          { text: "결·보강 세부 계획", isHeader: true },
        ],
      },
      ...classCoverages.map((cov) => ({
        cells: [
          { text: `${cov.date}\n${cov.period}` },
          { text: cov.classCode || "-" },
          { text: COVERAGE_METHOD_LABELS[cov.method] ?? cov.method },
          { text: cov.planNote || "-" },
        ],
      })),
    ];
    coverageBlocks.push(
      buildParagraph("4. 수업 결·보강 계획 (익명 메모)", 2, 2),
      buildTableParagraph([10500, 10500, 8200, 18990], coverageRows)
    );
  }

  const bodyBlocks = [
    // 첫 문단에 A4 공문 여백 secPr 포함 (위 20mm=5669, 아래 10mm=2835, 좌우 20mm=5669)
    `  <hp:p id="1" paraPrIDRef="1" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="1">
      <hp:secPr id="" textDirection="HORIZONTAL" spaceColumns="1134" tabStop="8000" outlineShapeIDRef="1" memoShapeIDRef="0" textVerticalWidthHead="0" masterPageCnt="0">
        <hp:grid lineGrid="0" charGrid="0" wonggojiFormat="0"/>
        <hp:startNum pageStartsOn="BOTH" page="0" pic="0" tbl="0" equation="0"/>
        <hp:visibility hideFirstHeader="0" hideFirstFooter="0" hideFirstMasterPage="0" border="SHOW_ALL" fill="SHOW_ALL" hideFirstPageNum="0" hideFirstEmptyLine="0" showLineNumber="0"/>
        <hp:pagePr landscape="WIDELY" width="59528" height="84188" gutterType="LEFT_ONLY">
          <hp:margin header="2835" footer="2835" gutter="0" left="5669" right="5669" top="5669" bottom="2835"/>
        </hp:pagePr>
      </hp:secPr>
      <hp:t>교원 복무 법정 일수 검토 확인서</hp:t>
    </hp:run>
  </hp:p>`,
    buildParagraph(
      `작성 기준: ${settings.regionName} | 검토 일자: ${generatedDate} | 개인정보 비포함(익명 시뮬레이션)`,
      1,
      4
    ),
    buildParagraph("1. 복무 산정 결과 요약", 2, 2),
    buildTableParagraph([13500, 34690], summaryRows),
    warningBlocks,
    buildParagraph("2. 「교원 복무업무 처리요령」 원문 조항 인용", 2, 2),
    buildTableParagraph([13500, 34690], citationRows),
    buildParagraph("3. 필수 증빙 체크리스트 및 나이스(NEIS) 상신 사유 예시", 2, 2),
    buildTableParagraph([13500, 34690], checklistAndDraftRows),
    ...coverageBlocks,
    buildParagraph(
      "※ 안내: 본 확인서는 교원 복무 상신 사전 검토 참고용 문서입니다. 복무 규정은 시도교육청별 세부 지침 및 법령 개정에 따라 달라질 수 있으므로, 나이스 최종 상신 전 반드시 소속 학교 결재권자(교감·교장) 및 복무담당자의 확인을 받으시기 바랍니다.",
      0,
      4
    ),
  ].filter(Boolean);

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<hs:sec xmlns:ha="http://www.hancom.co.kr/hwpml/2011/app" xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" xmlns:hp10="http://www.hancom.co.kr/hwpml/2016/paragraph" xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core" xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head" xmlns:hhs="http://www.hancom.co.kr/hwpml/2011/history" xmlns:hm="http://www.hancom.co.kr/hwpml/2011/master-page" xmlns:hpf="http://www.hancom.co.kr/schema/2011/hpf" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf/" xmlns:ooxmlchart="http://www.hancom.co.kr/hwpml/2016/ooxmlchart" xmlns:hwpunitchar="http://www.hancom.co.kr/hwpml/2016/HwpUnitChar" xmlns:epub="http://www.idpf.org/2007/ops" xmlns:config="urn:oasis:names:tc:opendocument:xmlns:config:1.0">
${bodyBlocks.join("\n")}
</hs:sec>
`;
}

export function buildPreviewText(payload: LeaveConfirmDocumentPayload): string {
  const { calcResult, settings } = payload;
  return [
    "교원 복무 법정 일수 검토 확인서",
    `유형: ${calcResult.categoryLabel} (${calcResult.subtypeLabel})`,
    `기간: ${calcResult.startDate} ~ ${calcResult.endDate} (복귀예정 ${calcResult.returnToWorkDate})`,
    `일수: 적용 ${calcResult.appliedDays}일 / ${calcResult.holidayRuleLabel}`,
    `기준: ${settings.regionName}`,
  ].join("\n");
}
