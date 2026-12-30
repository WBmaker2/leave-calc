import { addDays, formatKoreanDate } from "../calc/leaveRuleCalculator";
import type { LeaveCalcResult } from "../../types/leaveCalc";

function toIcsDate(isoDate: string): string {
  return isoDate.replace(/-/g, "");
}

function toIcsUtcStamp(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  const hh = String(date.getUTCHours()).padStart(2, "0");
  const mm = String(date.getUTCMinutes()).padStart(2, "0");
  const ss = String(date.getUTCSeconds()).padStart(2, "0");
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

/**
 * RFC 5545 표준 개인 복무 일정 .ics 문자열 생성
 * - 종일 일정의 DTEND는 배타적(exclusive)이므로 endDate + 1일 설정
 */
export function buildLeaveIcsContent(result: LeaveCalcResult, now = new Date()): string {
  const dtStart = toIcsDate(result.startDate);
  const dtEndExclusive = toIcsDate(addDays(result.endDate, 1));
  const dtStamp = toIcsUtcStamp(now);
  const uid = `leave-calc-${result.category}-${dtStart}-${now.getTime()}@leave-calc.local`;

  const summary = `[복무] ${result.categoryLabel} (${result.appliedDays}일)`;
  const descriptionLines = [
    `복무 구분: ${result.categoryLabel} - ${result.subtypeLabel}`,
    `기간: ${formatKoreanDate(result.startDate)} ~ ${formatKoreanDate(result.endDate)}`,
    `복귀 예정일: ${formatKoreanDate(result.returnToWorkDate)}`,
    `공휴일 규칙: ${result.holidayRuleLabel}`,
    `필수 증빙: ${result.requiredDocuments.join(" / ")}`,
    `※ LeaveCalc 익명 시뮬레이션 일정 (결재 승인 확인 필요)`,
  ];

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//LeaveCalc//Korean Teacher Leave Simulator//KO",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART;VALUE=DATE:${dtStart}`,
    `DTEND;VALUE=DATE:${dtEndExclusive}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(descriptionLines.join("\n"))}`,
    "TRANSP:OPAQUE",
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  return `${lines.join("\r\n")}\r\n`;
}

export function downloadLeaveIcs(result: LeaveCalcResult): string {
  const icsContent = buildLeaveIcsContent(result);
  const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
  const fileName = `복무일정_${result.category}_${result.startDate}.ics`;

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
