import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getHolidayName } from "../constants/koreanHolidays";
import {
  formatIsoDate,
  parseIsoDate,
} from "../services/calc/leaveRuleCalculator";
import type { CalendarMarkedDay, LeaveCalcResult } from "../types/leaveCalc";

interface MiniCalendarTimelineProps {
  calcResult: LeaveCalcResult;
  extraHolidays: string[];
}

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"] as const;

interface YearMonth {
  year: number;
  month: number;
}

function getYearMonth(dateStr: string): YearMonth {
  const dt = parseIsoDate(dateStr);
  return { year: dt.getUTCFullYear(), month: dt.getUTCMonth() };
}

function addMonths(ym: YearMonth, delta: number): YearMonth {
  const total = ym.year * 12 + ym.month + delta;
  return { year: Math.floor(total / 12), month: ((total % 12) + 12) % 12 };
}

function buildMonthCells(
  ym: YearMonth,
  extraHolidays: string[],
  markedMap: Map<string, CalendarMarkedDay>
) {
  const firstDay = new Date(Date.UTC(ym.year, ym.month, 1));
  const startDow = firstDay.getUTCDay();
  const daysInMonth = new Date(Date.UTC(ym.year, ym.month + 1, 0)).getUTCDate();

  const cells: Array<{
    dateStr: string | null;
    dayNum: number | null;
    dow: number;
    holidayName: string | null;
    mark?: CalendarMarkedDay;
  }> = [];

  for (let i = 0; i < startDow; i += 1) {
    cells.push({ dateStr: null, dayNum: null, dow: i, holidayName: null });
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    const dt = new Date(Date.UTC(ym.year, ym.month, day));
    const dateStr = formatIsoDate(dt);
    const dow = dt.getUTCDay();
    cells.push({
      dateStr,
      dayNum: day,
      dow,
      holidayName: getHolidayName(dateStr, extraHolidays),
      mark: markedMap.get(dateStr),
    });
  }

  while (cells.length % 7 !== 0) {
    cells.push({
      dateStr: null,
      dayNum: null,
      dow: cells.length % 7,
      holidayName: null,
    });
  }

  return cells;
}

function MonthGrid({
  ym,
  extraHolidays,
  markedMap,
  compact,
}: {
  ym: YearMonth;
  extraHolidays: string[];
  markedMap: Map<string, CalendarMarkedDay>;
  compact: boolean;
}) {
  const cells = useMemo(
    () => buildMonthCells(ym, extraHolidays, markedMap),
    [ym.year, ym.month, extraHolidays, markedMap]
  );

  return (
    <div className="min-w-0">
      <div className="mb-1.5 text-center text-xs font-semibold text-slate-800 tabular-nums">
        {ym.year}년 {ym.month + 1}월
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium">
        {WEEKDAYS.map((dayName, idx) => (
          <div
            key={dayName}
            className={`py-0.5 ${
              idx === 0
                ? "text-rose-600"
                : idx === 6
                ? "text-sky-600"
                : "text-slate-500"
            }`}
          >
            {dayName}
          </div>
        ))}
      </div>

      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((cell, idx) => {
          if (!cell.dateStr || cell.dayNum === null) {
            return (
              <div
                key={`empty-${idx}`}
                className={`${compact ? "h-10" : "h-11"} rounded-lg bg-slate-50/50`}
              />
            );
          }

          let cellClass = "border-transparent bg-white text-slate-700";
          let badgeText = "";

          if (cell.mark) {
            switch (cell.mark.kind) {
              case "leave_applied":
                cellClass = "border-teal-600 bg-teal-600 text-white font-semibold";
                badgeText = cell.mark.label ?? "휴가";
                break;
              case "holiday_excluded":
                cellClass = "border-rose-200 bg-rose-50 text-rose-700 font-medium";
                badgeText = "제외";
                break;
              case "weekend_excluded":
                cellClass = "border-slate-200 bg-slate-100 text-slate-500";
                badgeText = compact ? "주말" : "주말제외";
                break;
              case "holiday_included":
                cellClass = "border-amber-400 bg-amber-100 text-amber-900 font-semibold";
                badgeText = "산입";
                break;
              case "weekend_included":
                cellClass = "border-teal-300 bg-teal-100 text-teal-900 font-medium";
                badgeText = "역일";
                break;
              case "delivery_date":
                cellClass = "border-indigo-600 bg-indigo-600 text-white font-semibold";
                badgeText = "예정일";
                break;
              case "return_date":
                cellClass = "border-emerald-600 bg-emerald-50 text-emerald-800 font-semibold";
                badgeText = "복귀";
                break;
            }
          } else if (cell.holidayName) {
            cellClass = "border-transparent bg-rose-50/60 text-rose-600";
          } else if (cell.dow === 0) {
            cellClass = "border-transparent bg-white text-rose-600";
          } else if (cell.dow === 6) {
            cellClass = "border-transparent bg-white text-sky-600";
          }

          const titleText = [
            cell.dateStr,
            cell.holidayName ? `공휴일: ${cell.holidayName}` : null,
            cell.mark?.label ? `상태: ${cell.mark.label}` : null,
          ]
            .filter(Boolean)
            .join(" · ");

          return (
            <div
              key={cell.dateStr}
              title={titleText}
              className={`flex ${compact ? "h-10" : "h-11"} flex-col items-center justify-center rounded-lg border px-0.5 text-center transition-colors ${cellClass}`}
            >
              <span className="text-xs leading-none tabular-nums">{cell.dayNum}</span>
              {badgeText ? (
                <span className="mt-1 max-w-full truncate text-[9px] leading-none opacity-95">
                  {badgeText}
                </span>
              ) : cell.holidayName ? (
                <span className="mt-1 max-w-full truncate text-[9px] leading-none text-rose-600">
                  {cell.holidayName.slice(0, 3)}
                </span>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function MiniCalendarTimeline({
  calcResult,
  extraHolidays,
}: MiniCalendarTimelineProps) {
  const startYm = useMemo(() => getYearMonth(calcResult.startDate), [calcResult.startDate]);
  const endYm = useMemo(() => getYearMonth(calcResult.endDate), [calcResult.endDate]);
  const deliveryMark = useMemo(
    () => calcResult.markedDays.find((d) => d.kind === "delivery_date"),
    [calcResult.markedDays]
  );
  const deliveryYm = useMemo(
    () => (deliveryMark ? getYearMonth(deliveryMark.date) : null),
    [deliveryMark]
  );

  const [viewYm, setViewYm] = useState(startYm);

  useEffect(() => {
    setViewYm(startYm);
  }, [startYm.year, startYm.month]);

  const markedMap = useMemo(() => {
    const map = new Map<string, CalendarMarkedDay>();
    for (const item of calcResult.markedDays) {
      map.set(item.date, item);
    }
    return map;
  }, [calcResult.markedDays]);

  const spansMultipleMonths =
    startYm.year !== endYm.year || startYm.month !== endYm.month;
  const secondYm = useMemo(() => addMonths(viewYm, 1), [viewYm]);

  return (
    <section
      aria-label="복무 일정 미니 달력"
      className="rounded-xl border border-slate-200 bg-white p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            복무 적용 캘린더 타임라인
            {spansMultipleMonths && (
              <span className="ml-1.5 rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-medium text-teal-800">
                2개월 연속 보기
              </span>
            )}
          </h3>
          <p className="text-xs text-slate-500">{calcResult.holidayRuleLabel}</p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {spansMultipleMonths && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setViewYm(startYm)}
                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                시작월
              </button>
              {deliveryYm && (
                <button
                  type="button"
                  onClick={() => setViewYm(deliveryYm)}
                  className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-1 text-xs font-medium text-indigo-800 hover:bg-indigo-100"
                >
                  예정월
                </button>
              )}
              <button
                type="button"
                onClick={() => setViewYm(endYm)}
                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                종료월
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => setViewYm((prev) => addMonths(prev, -1))}
            aria-label="이전 달 보기"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setViewYm((prev) => addMonths(prev, 1))}
            aria-label="다음 달 보기"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* 월 경계에 걸친 복무는 md 이상에서 2개월 동시 렌더링 */}
      <div
        className={
          spansMultipleMonths
            ? "grid grid-cols-1 gap-4 md:grid-cols-2"
            : "grid grid-cols-1"
        }
      >
        <MonthGrid
          ym={viewYm}
          extraHolidays={extraHolidays}
          markedMap={markedMap}
          compact={spansMultipleMonths}
        />
        {spansMultipleMonths && (
          <MonthGrid
            ym={secondYm}
            extraHolidays={extraHolidays}
            markedMap={markedMap}
            compact
          />
        )}
      </div>

      {/* 범례 */}
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-slate-100 pt-2.5 text-[11px] text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-teal-600" />
          복무 적용일
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm border border-rose-300 bg-rose-50" />
          공휴일(제외)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm border border-amber-400 bg-amber-100" />
          공휴일·주말(역일 산입)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm border border-emerald-600 bg-emerald-50" />
          출근 복귀 예정일
        </span>
      </div>

      {calcResult.holidaysInRange.length > 0 && (
        <div className="mt-2.5 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
          <span className="font-semibold text-slate-800">기간 내 법정 공휴일: </span>
          {calcResult.holidaysInRange.map((h, i) => (
            <span key={h.date} className="tabular-nums">
              {i > 0 ? ", " : ""}
              {h.date}({h.name}·{h.counted ? "산입" : "제외"})
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
