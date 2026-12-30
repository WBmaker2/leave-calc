import { addDays } from "../calc/leaveRuleCalculator";

export interface ImportedSchoolHoliday {
  date: string; // YYYY-MM-DD
  summary: string;
}

const HOLIDAY_KEYWORDS = [
  "개교",
  "기념일",
  "재량",
  "휴업",
  "휴교",
  "공휴",
  "대체",
  "효도",
  "단기방학",
  "창립",
];

function parseIcsDateValue(raw: string): string | null {
  const m = /(\d{4})(\d{2})(\d{2})/.exec(raw.trim());
  if (!m) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

/**
 * 학교 학사일정 .ics (RFC 5545) 파일에서 개교기념일·재량휴업일 등 휴업 일자를 파싱
 * - filterHolidayKeywords=true 이면 휴업/개교기념일 키워드가 포함된 일정만 추출
 * - filterHolidayKeywords=false 이면 파일 내 모든 VEVENT 날짜를 추출
 */
export function parseSchoolHolidaysFromIcs(
  icsContent: string,
  filterHolidayKeywords = true
): ImportedSchoolHoliday[] {
  // RFC 5545 line unfolding (\r\n + space/tab)
  const unfolded = icsContent.replace(/\r?\n[ \t]/g, "");
  const blocks = unfolded.split("BEGIN:VEVENT").slice(1);
  const results = new Map<string, ImportedSchoolHoliday>();

  for (const rawBlock of blocks) {
    const block = rawBlock.split("END:VEVENT")[0] ?? "";
    const lines = block.split(/\r?\n/);

    let dtStartRaw = "";
    let dtEndRaw = "";
    let isAllDay = false;
    let summary = "";

    for (const line of lines) {
      if (line.startsWith("DTSTART")) {
        if (line.includes("VALUE=DATE")) isAllDay = true;
        dtStartRaw = line.split(":").slice(1).join(":");
      } else if (line.startsWith("DTEND")) {
        dtEndRaw = line.split(":").slice(1).join(":");
      } else if (line.startsWith("SUMMARY")) {
        summary = line
          .split(":")
          .slice(1)
          .join(":")
          .replace(/\\n/g, " ")
          .replace(/\\,/g, ",")
          .replace(/\\;/g, ";")
          .trim();
      }
    }

    const startDate = parseIcsDateValue(dtStartRaw);
    if (!startDate) continue;

    if (
      filterHolidayKeywords &&
      summary &&
      !HOLIDAY_KEYWORDS.some((kw) => summary.includes(kw))
    ) {
      continue;
    }

    const endDateParsed = dtEndRaw ? parseIcsDateValue(dtEndRaw) : null;
    // 종일 일정(VALUE=DATE)의 DTEND는 배타적이므로 하루 빼서 포함 범위 산정
    let inclusiveEnd = startDate;
    if (endDateParsed && endDateParsed > startDate) {
      inclusiveEnd = isAllDay ? addDays(endDateParsed, -1) : endDateParsed;
    }

    // 과도한 방학 기간(예: 45일 이상) 일괄 추가 방지: 휴업일 기준 최대 14일 연속까지만 전개
    let cursor = startDate;
    let guard = 0;
    while (cursor <= inclusiveEnd && guard < 14) {
      if (!results.has(cursor)) {
        results.set(cursor, {
          date: cursor,
          summary: summary || "학교 지정 휴업일",
        });
      }
      cursor = addDays(cursor, 1);
      guard += 1;
    }
  }

  return Array.from(results.values()).sort((a, b) => a.date.localeCompare(b.date));
}
