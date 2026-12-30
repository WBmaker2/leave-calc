/**
 * 교원 시간 단위 복무(지각·조퇴·외출) 누계 환산기
 * - 「국가공무원 복무규정」 제17조: 지각·조퇴·외출 누계 8시간(480분) = 연가/병가 1일
 * - 점심시간(기본 12:00~13:00)이 포함되면 근무시간 차감에서 자동 제외
 */

export interface TimeLeaveEntry {
  id: string;
  date: string;
  kind: "late" | "early_leave" | "outing";
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  excludeLunch: boolean;
}

export interface TimeConversionOptions {
  lunchStart?: string; // default "12:00"
  lunchEnd?: string; // default "13:00"
  minutesPerDay?: number; // default 480 (8 hours)
}

export interface TimeLeaveItemComputed extends TimeLeaveEntry {
  rawMinutes: number;
  lunchDeductedMinutes: number;
  effectiveMinutes: number;
  formattedDuration: string;
}

export interface TimeConversionSummary {
  items: TimeLeaveItemComputed[];
  totalMinutes: number;
  equivalentDays: number;
  remainingHours: number;
  remainingMinutes: number;
  decimalDays: number;
  formattedLabel: string;
  nextFullDayRemainingMinutes: number;
}

export function parseTimeToMinutes(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return 0;
  const h = Math.max(0, Math.min(23, Number(m[1])));
  const min = Math.max(0, Math.min(59, Number(m[2])));
  return h * 60 + min;
}

export function formatMinutesKorean(totalMinutes: number): string {
  const safe = Math.max(0, Math.floor(totalMinutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}분`;
  if (m === 0) return `${h}시간`;
  return `${h}시간 ${m}분`;
}

export function computeSingleTimeEntryMinutes(
  entry: TimeLeaveEntry,
  options: TimeConversionOptions = {}
): TimeLeaveItemComputed {
  const start = parseTimeToMinutes(entry.startTime);
  const end = parseTimeToMinutes(entry.endTime);
  const rawMinutes = Math.max(0, end - start);

  let lunchDeductedMinutes = 0;
  if (entry.excludeLunch && rawMinutes > 0) {
    const lunchStart = parseTimeToMinutes(options.lunchStart ?? "12:00");
    const lunchEnd = parseTimeToMinutes(options.lunchEnd ?? "13:00");
    const overlapStart = Math.max(start, lunchStart);
    const overlapEnd = Math.min(end, lunchEnd);
    lunchDeductedMinutes = Math.max(0, overlapEnd - overlapStart);
  }

  const effectiveMinutes = Math.max(0, rawMinutes - lunchDeductedMinutes);
  return {
    ...entry,
    rawMinutes,
    lunchDeductedMinutes,
    effectiveMinutes,
    formattedDuration: formatMinutesKorean(effectiveMinutes),
  };
}

export function convertTimeLeaveEntries(
  entries: TimeLeaveEntry[],
  options: TimeConversionOptions = {}
): TimeConversionSummary {
  const minutesPerDay = options.minutesPerDay ?? 480;
  const items = entries.map((e) => computeSingleTimeEntryMinutes(e, options));
  const totalMinutes = items.reduce((acc, item) => acc + item.effectiveMinutes, 0);

  const equivalentDays = Math.floor(totalMinutes / minutesPerDay);
  const remainderMinutes = totalMinutes % minutesPerDay;
  const remainingHours = Math.floor(remainderMinutes / 60);
  const remainingMinutes = remainderMinutes % 60;
  const decimalDays = Number((totalMinutes / minutesPerDay).toFixed(2));

  const parts: string[] = [];
  if (equivalentDays > 0) parts.push(`${equivalentDays}일`);
  if (remainingHours > 0) parts.push(`${remainingHours}시간`);
  if (remainingMinutes > 0 || parts.length === 0) parts.push(`${remainingMinutes}분`);

  const nextFullDayRemainingMinutes =
    remainderMinutes === 0 ? 0 : minutesPerDay - remainderMinutes;

  return {
    items,
    totalMinutes,
    equivalentDays,
    remainingHours,
    remainingMinutes,
    decimalDays,
    formattedLabel: `${parts.join(" ")} (총 ${formatMinutesKorean(totalMinutes)})`,
    nextFullDayRemainingMinutes,
  };
}
