import { describe, expect, it } from "vitest";
import { createInitialSimulationInput } from "../hooks/useLeaveSimulator";
import { parseSchoolHolidaysFromIcs } from "../services/calendar/icsHolidayImporter";
import { convertTimeLeaveEntries } from "../services/calc/timeLeaveConverter";
import {
  buildAnonymousShareUrl,
  decodeAnonymousShareHash,
  encodeAnonymousSharePayload,
} from "../services/share/anonymousShareLink";

describe("Phase A~C 신규 유틸리티 (시간 환산·익명 공유·학사일정 ICS)", () => {
  it("지각·조퇴·외출 시간 누계 환산기가 점심시간을 공제하고 8시간(480분)=1일 경계를 정확히 계산한다", () => {
    // 11:00~14:00 (180분 - 점심 60분 = 120분) + 08:30~15:29 (419분 - 점심 60분 = 359분) = 479분 (0일 7시간 59분)
    const underDay = convertTimeLeaveEntries([
      {
        id: "1",
        date: "2026-04-06",
        kind: "outing",
        startTime: "11:00",
        endTime: "14:00",
        excludeLunch: true,
      },
      {
        id: "2",
        date: "2026-04-07",
        kind: "early_leave",
        startTime: "08:30",
        endTime: "15:29",
        excludeLunch: true,
      },
    ]);
    expect(underDay.items[0].lunchDeductedMinutes).toBe(60);
    expect(underDay.items[0].effectiveMinutes).toBe(120);
    expect(underDay.totalMinutes).toBe(479);
    expect(underDay.equivalentDays).toBe(0);
    expect(underDay.remainingHours).toBe(7);
    expect(underDay.remainingMinutes).toBe(59);
    expect(underDay.nextFullDayRemainingMinutes).toBe(1);

    // 정확히 480분 (8시간) = 1일 0시간
    const exactDay = convertTimeLeaveEntries([
      {
        id: "3",
        date: "2026-04-08",
        kind: "outing",
        startTime: "08:30",
        endTime: "17:30",
        excludeLunch: true,
      },
    ]);
    expect(exactDay.totalMinutes).toBe(480);
    expect(exactDay.equivalentDays).toBe(1);
    expect(exactDay.remainingHours).toBe(0);
    expect(exactDay.remainingMinutes).toBe(0);
    expect(exactDay.nextFullDayRemainingMinutes).toBe(0);
  });

  it("익명 공유 URL 해시가 복무 조건을 왕복 복원하면서 자유 입력(customQuestion) 등 PII 위험 텍스트를 제외한다", () => {
    const initial = createInitialSimulationInput();
    const modified = {
      ...initial,
      category: "family_care" as const,
      familyCare: {
        startDate: "2026-05-18",
        requestedDays: 4,
        usedPaidDaysThisYear: 0,
        usedTotalDaysThisYear: 1,
        childrenCount: 2,
        isSingleParentOrDisabledChild: true,
        careReason: "child_school_event" as const,
      },
      customQuestion: "홍길동 교사 010-1111-2222 서울XX초 문의",
    };

    const hash = encodeAnonymousSharePayload(modified);
    const fullUrl = buildAnonymousShareUrl("https://wbmaker2.github.io/leave-calc/", modified);
    expect(fullUrl.startsWith("https://wbmaker2.github.io/leave-calc/#s=")).toBe(true);

    const restored = decodeAnonymousShareHash(hash, initial);
    expect(restored).not.toBeNull();
    expect(restored!.category).toBe("family_care");
    expect(restored!.familyCare.startDate).toBe("2026-05-18");
    expect(restored!.familyCare.childrenCount).toBe(2);
    // Zero-PII 불변식: customQuestion은 공유 링크에 절대 포함되지 않음
    expect(restored!.customQuestion).toBe("");
    expect(JSON.stringify(restored)).not.toContain("홍길동");
    expect(JSON.stringify(restored)).not.toContain("010-1111-2222");
  });

  it("학교 학사일정 .ics 파일에서 개교기념일과 재량휴업일을 정확히 파싱한다", () => {
    const sampleIcs = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "BEGIN:VEVENT",
      "DTSTART;VALUE=DATE:20260501",
      "DTEND;VALUE=DATE:20260502",
      "SUMMARY:개교기념일",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "DTSTART;VALUE=DATE:20260504",
      "DTEND;VALUE=DATE:20260505",
      "SUMMARY:학교장 재량휴업일",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "DTSTART;VALUE=DATE:20260515",
      "DTEND;VALUE=DATE:20260516",
      "SUMMARY:중간고사",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    const holidays = parseSchoolHolidaysFromIcs(sampleIcs, true);
    expect(holidays).toEqual([
      { date: "2026-05-01", summary: "개교기념일" },
      { date: "2026-05-04", summary: "학교장 재량휴업일" },
    ]);
  });
});
