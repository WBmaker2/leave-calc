import JSZip from "jszip";
import { HWPX_MIMETYPE } from "./leaveConfirmHwpxBuilder";
import {
  buildContainerXml,
  buildManifestXml,
  buildSettingsXml,
} from "./templates/containerXml";
import { buildContentHpf, buildVersionXml, escapeXml } from "./templates/contentHpf";
import { buildHeaderXml } from "./templates/headerXml";

export interface BatchReportRow {
  categoryLabel: string;
  subtypeLabel: string;
  startDate: string;
  endDate: string;
  appliedDays: number;
  note: string;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * 한셀·MS Excel 한글 호환 UTF-8 BOM CSV 생성
 */
export function buildBatchCsvContent(rows: BatchReportRow[]): string {
  const header = ["연번", "복무 유형", "세부 구분", "시작일", "종료일", "적용 일수(일)", "비고"];
  const lines = [
    header.map(escapeCsvCell).join(","),
    ...rows.map((r, idx) =>
      [
        idx + 1,
        r.categoryLabel,
        r.subtypeLabel,
        r.startDate,
        r.endDate,
        r.appliedDays,
        r.note,
      ]
        .map(escapeCsvCell)
        .join(",")
    ),
  ];
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export function downloadBatchCsv(rows: BatchReportRow[], filePrefix = "복무일괄검토"): string {
  const content = buildBatchCsvContent(rows);
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
  const dateTag = new Date().toISOString().slice(0, 10);
  const fileName = `${filePrefix}_${dateTag}.csv`;

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return fileName;
}

/**
 * 다건 통합 복무 검토 요약표 .hwpx 빌더 (mimetype 최우선 STORE 무압축 준수)
 */
export async function buildBatchSummaryHwpxBytes(params: {
  title: string;
  regionName: string;
  rows: BatchReportRow[];
  generatedAtIso: string;
}): Promise<Uint8Array> {
  const { title, regionName, rows, generatedAtIso } = params;
  const dateStr = generatedAtIso.slice(0, 10);
  const colWidths = [3500, 8800, 12000, 11400, 4200, 8290]; // 합계 48190 HWPUNIT

  let paraId = 100;
  const nextP = () => String(++paraId);

  const tableRows: Array<Array<{ text: string; header?: boolean }>> = [
    [
      { text: "연번", header: true },
      { text: "복무 유형", header: true },
      { text: "세부 구분", header: true },
      { text: "적용 기간", header: true },
      { text: "일수", header: true },
      { text: "비고", header: true },
    ],
    ...rows.map((r, idx) => [
      { text: String(idx + 1) },
      { text: r.categoryLabel },
      { text: r.subtypeLabel },
      { text: `${r.startDate} ~ ${r.endDate}` },
      { text: `${r.appliedDays}일` },
      { text: r.note || "-" },
    ]),
  ];

  const trXml = tableRows
    .map((cells, rIdx) => {
      const tcXml = cells
        .map((cell, cIdx) => {
          const borderFill = cell.header ? 3 : 2;
          const charPr = cell.header ? 3 : 0;
          return `      <hp:tc name="" header="${cell.header ? 1 : 0}" hasMargin="1" protect="0" editable="0" dirty="0" borderFillIDRef="${borderFill}">
        <hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">
          <hp:p id="${nextP()}" paraPrIDRef="3" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
            <hp:run charPrIDRef="${charPr}">
              <hp:t>${escapeXml(cell.text)}</hp:t>
            </hp:run>
          </hp:p>
        </hp:subList>
        <hp:cellAddr colAddr="${cIdx}" rowAddr="${rIdx}"/>
        <hp:cellSpan colSpan="1" rowSpan="1"/>
        <hp:cellSz width="${colWidths[cIdx]}" height="2200"/>
        <hp:cellMargin left="180" right="180" top="120" bottom="120"/>
      </hp:tc>`;
        })
        .join("\n");
      return `    <hp:tr>\n${tcXml}\n    </hp:tr>`;
    })
    .join("\n");

  const sectionXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<hs:sec xmlns:ha="http://www.hancom.co.kr/hwpml/2011/app" xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" xmlns:hp10="http://www.hancom.co.kr/hwpml/2016/paragraph" xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core" xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head" xmlns:hhs="http://www.hancom.co.kr/hwpml/2011/history" xmlns:hm="http://www.hancom.co.kr/hwpml/2011/master-page" xmlns:hpf="http://www.hancom.co.kr/schema/2011/hpf" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf/" xmlns:ooxmlchart="http://www.hancom.co.kr/hwpml/2016/ooxmlchart" xmlns:hwpunitchar="http://www.hancom.co.kr/hwpml/2016/HwpUnitChar" xmlns:epub="http://www.idpf.org/2007/ops" xmlns:config="urn:oasis:names:tc:opendocument:xmlns:config:1.0">
  <hp:p id="1" paraPrIDRef="1" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="1">
      <hp:secPr id="" textDirection="HORIZONTAL" spaceColumns="1134" tabStop="8000" outlineShapeIDRef="1" memoShapeIDRef="0" textVerticalWidthHead="0" masterPageCnt="0">
        <hp:grid lineGrid="0" charGrid="0" wonggojiFormat="0"/>
        <hp:startNum pageStartsOn="BOTH" page="0" pic="0" tbl="0" equation="0"/>
        <hp:visibility hideFirstHeader="0" hideFirstFooter="0" hideFirstMasterPage="0" border="SHOW_ALL" fill="SHOW_ALL" hideFirstPageNum="0" hideFirstEmptyLine="0" showLineNumber="0"/>
        <hp:pagePr landscape="WIDELY" width="59528" height="84188" gutterType="LEFT_ONLY">
          <hp:margin header="2835" footer="2835" gutter="0" left="5669" right="5669" top="5669" bottom="2835"/>
        </hp:pagePr>
      </hp:secPr>
      <hp:t>${escapeXml(title)}</hp:t>
    </hp:run>
  </hp:p>
  <hp:p id="${nextP()}" paraPrIDRef="1" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="4">
      <hp:t>${escapeXml(`적용 기준: ${regionName} | 출력 일자: ${dateStr} | 총 ${rows.length}건 (개인정보 비포함)`)}</hp:t>
    </hp:run>
  </hp:p>
  <hp:p id="${nextP()}" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="0">
      <hp:tbl id="3000001" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="1" rowCnt="${tableRows.length}" colCnt="6" cellSpacing="0" borderFillIDRef="2" noAdjust="0">
        <hp:sz width="48190" widthRelTo="ABSOLUTE" height="${tableRows.length * 2200}" heightRelTo="ABSOLUTE" protect="0"/>
        <hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>
        <hp:outMargin left="0" right="0" top="120" bottom="240"/>
        <hp:inMargin left="180" right="180" top="100" bottom="100"/>
${trXml}
      </hp:tbl>
    </hp:run>
  </hp:p>
  <hp:p id="${nextP()}" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="4">
      <hp:t>※ 본 일괄 요약표는 교무실 사전 복무 검토 참고용이며, 최종 나이스(NEIS) 상신 전 결재권자 확인을 받으시기 바랍니다.</hp:t>
    </hp:run>
  </hp:p>
</hs:sec>
`;

  const zip = new JSZip();
  zip.file("mimetype", HWPX_MIMETYPE, { compression: "STORE" });
  zip.file("version.xml", buildVersionXml(), { compression: "DEFLATE" });
  zip.file("settings.xml", buildSettingsXml(), { compression: "DEFLATE" });
  zip.file("META-INF/container.xml", buildContainerXml(), { compression: "DEFLATE" });
  zip.file("META-INF/manifest.xml", buildManifestXml(), { compression: "DEFLATE" });
  zip.file("Contents/content.hpf", buildContentHpf(title, generatedAtIso), {
    compression: "DEFLATE",
  });
  zip.file("Contents/header.xml", buildHeaderXml(), { compression: "DEFLATE" });
  zip.file("Contents/section0.xml", sectionXml, { compression: "DEFLATE" });
  zip.file(
    "Preview/PrvText.txt",
    `${title}\n총 ${rows.length}건 (${dateStr})`,
    { compression: "DEFLATE" }
  );

  return zip.generateAsync({ type: "uint8array", mimeType: HWPX_MIMETYPE });
}

export async function downloadBatchSummaryHwpx(params: {
  title: string;
  regionName: string;
  rows: BatchReportRow[];
  filePrefix?: string;
}): Promise<string> {
  const generatedAtIso = new Date().toISOString();
  const bytes = await buildBatchSummaryHwpxBytes({ ...params, generatedAtIso });
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: HWPX_MIMETYPE });
  const fileName = `${params.filePrefix ?? "복무통합검토표"}_${generatedAtIso.slice(0, 10)}.hwpx`;

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return fileName;
}
