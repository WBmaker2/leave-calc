import { useRef } from "react";
import {
  Baby,
  BriefcaseMedical,
  CalendarClock,
  CalendarDays,
  HeartHandshake,
  MessageSquareText,
  Sparkles,
} from "lucide-react";
import {
  ANNUAL_LEAVE_SERVICE_BRACKETS,
  FAMILY_EVENT_RULES,
  LEAVE_CATEGORY_META,
  MATERNITY_RULES,
  OFFICIAL_LEAVE_REASONS,
} from "../constants/leaveRuleTables";
import {
  QUICK_SCENARIO_PRESETS,
  type QuickScenarioPreset,
} from "../hooks/useLeaveSimulator";
import type {
  CustomRuleSettings,
  FamilyEventCode,
  LeaveCalcResult,
  LeaveCategory,
  LeaveSimulationInput,
  MaternityType,
} from "../types/leaveCalc";
import { MiniCalendarTimeline } from "./MiniCalendarTimeline";

interface LeaveSimulatorTabsProps {
  input: LeaveSimulationInput;
  setInput: React.Dispatch<React.SetStateAction<LeaveSimulationInput>>;
  setCategory: (category: LeaveCategory) => void;
  calcResult: LeaveCalcResult;
  settings: CustomRuleSettings;
  onApplyPreset: (preset: QuickScenarioPreset) => void;
}

const CATEGORY_ICONS: Record<LeaveCategory, React.ComponentType<{ className?: string }>> = {
  annual: CalendarDays,
  family_event: HeartHandshake,
  maternity: Baby,
  childcare_maternal_time: CalendarClock,
  sick_official: BriefcaseMedical,
};

export function LeaveSimulatorTabs({
  input,
  setInput,
  setCategory,
  calcResult,
  settings,
  onApplyPreset,
}: LeaveSimulatorTabsProps) {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleTabKeyDown = (e: React.KeyboardEvent, currentIndex: number) => {
    const count = LEAVE_CATEGORY_META.length;
    let nextIdx: number | null = null;
    if (e.key === "ArrowRight") nextIdx = (currentIndex + 1) % count;
    else if (e.key === "ArrowLeft") nextIdx = (currentIndex - 1 + count) % count;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = count - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      const targetMeta = LEAVE_CATEGORY_META[nextIdx];
      setCategory(targetMeta.id);
      tabRefs.current[nextIdx]?.focus();
    }
  };

  return (
    <div className="space-y-4">
      {/* 빠른 현장 시나리오 프리셋 */}
      <section
        aria-label="자주 묻는 현장 시나리오 프리셋"
        className="rounded-xl border border-slate-200 bg-white px-4 py-3"
      >
        <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
          <Sparkles className="h-3.5 w-3.5 text-teal-700" />
          <span>교무실 대표 시나리오 빠른 불러오기</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {QUICK_SCENARIO_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onApplyPreset(preset)}
              title={preset.description}
              className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-teal-300 hover:bg-teal-50 hover:text-teal-900"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </section>

      {/* 5대 복무 시뮬레이터 카드 */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {/* 단일 행 접근성 탭바 */}
        <div
          role="tablist"
          aria-label="교원 복무 유형 선택"
          className="flex overflow-x-auto border-b border-slate-200 bg-slate-50/70 px-2"
        >
          {LEAVE_CATEGORY_META.map((meta, idx) => {
            const Icon = CATEGORY_ICONS[meta.id];
            const isSelected = input.category === meta.id;
            return (
              <button
                key={meta.id}
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                id={`tab-${meta.id}`}
                role="tab"
                type="button"
                aria-selected={isSelected}
                tabIndex={isSelected ? 0 : -1}
                onClick={() => setCategory(meta.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={`flex shrink-0 items-center gap-1.5 px-3.5 py-3 text-xs font-semibold transition-colors ${
                  isSelected
                    ? "text-teal-800"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${isSelected ? "text-teal-700" : "text-slate-400"}`} />
                <span>{meta.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* 선택된 복무 입력 폼 */}
        <div
          role="tabpanel"
          aria-labelledby={`tab-${input.category}`}
          className="space-y-4 p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {LEAVE_CATEGORY_META.find((m) => m.id === input.category)?.label}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {LEAVE_CATEGORY_META.find((m) => m.id === input.category)?.summary}
              </p>
            </div>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700">
              {LEAVE_CATEGORY_META.find((m) => m.id === input.category)?.holidayRuleBadge}
            </span>
          </div>

          {/* 1. 연가 & 복직 비례 연가 */}
          {input.category === "annual" && (
            <fieldset className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <legend className="sr-only">연가 및 휴직 복직 비례 산정 조건</legend>

              <div className="sm:col-span-2">
                <label htmlFor="annual-bracket" className="mb-1.5 block text-xs font-semibold text-slate-700">
                  재직기간 구간 (기본 연가 일수)
                </label>
                <select
                  id="annual-bracket"
                  value={input.annual.serviceBracketId}
                  onChange={(e) =>
                    setInput((prev) => ({
                      ...prev,
                      annual: { ...prev.annual, serviceBracketId: e.target.value },
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900"
                >
                  {ANNUAL_LEAVE_SERVICE_BRACKETS.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label} — 기본 {b.baseDays}일
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="annual-absence-months" className="mb-1.5 block text-xs font-semibold text-slate-700">
                  당해 연도 휴직(미근무) 월수
                </label>
                <input
                  id="annual-absence-months"
                  type="number"
                  min={0}
                  max={12}
                  step={1}
                  value={input.annual.leaveOfAbsenceMonths}
                  onChange={(e) =>
                    setInput((prev) => ({
                      ...prev,
                      annual: {
                        ...prev.annual,
                        leaveOfAbsenceMonths: Math.max(0, Math.min(12, Number(e.target.value) || 0)),
                      },
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  복직 연도 비례: (12 - 휴직월수) ÷ 12 × 기본연가
                </p>
              </div>

              <div>
                <label htmlFor="annual-used-days" className="mb-1.5 block text-xs font-semibold text-slate-700">
                  올해 기사용 연가 (일)
                </label>
                <input
                  id="annual-used-days"
                  type="number"
                  min={0}
                  max={30}
                  step={0.5}
                  value={input.annual.usedDaysThisYear}
                  onChange={(e) =>
                    setInput((prev) => ({
                      ...prev,
                      annual: {
                        ...prev.annual,
                        usedDaysThisYear: Math.max(0, Number(e.target.value) || 0),
                      },
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="annual-start-date" className="mb-1.5 block text-xs font-semibold text-slate-700">
                  연가 시작일
                </label>
                <input
                  id="annual-start-date"
                  type="date"
                  value={input.annual.startDate}
                  onChange={(e) =>
                    setInput((prev) => ({
                      ...prev,
                      annual: { ...prev.annual, startDate: e.target.value },
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="annual-req-days" className="mb-1.5 block text-xs font-semibold text-slate-700">
                  신청 연가 일수 (근무일)
                </label>
                <input
                  id="annual-req-days"
                  type="number"
                  min={1}
                  max={21}
                  value={input.annual.requestedDays}
                  onChange={(e) =>
                    setInput((prev) => ({
                      ...prev,
                      annual: {
                        ...prev.annual,
                        requestedDays: Math.max(1, Number(e.target.value) || 1),
                      },
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </fieldset>
          )}

          {/* 2. 경조사 특별휴가 */}
          {input.category === "family_event" && (
            <fieldset className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <legend className="sr-only">경조사 특별휴가 입력 조건</legend>

              <div className="sm:col-span-2">
                <label htmlFor="family-event-code" className="mb-1.5 block text-xs font-semibold text-slate-700">
                  경조사 사유 구분
                </label>
                <select
                  id="family-event-code"
                  value={input.familyEvent.eventCode}
                  onChange={(e) =>
                    setInput((prev) => ({
                      ...prev,
                      familyEvent: {
                        ...prev.familyEvent,
                        eventCode: e.target.value as FamilyEventCode,
                      },
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900"
                >
                  {Object.values(FAMILY_EVENT_RULES).map((rule) => {
                    const days =
                      rule.code === "spouse_birth"
                        ? settings.spouseBirthDays
                        : rule.defaultDays;
                    return (
                      <option key={rule.code} value={rule.code}>
                        [{rule.group}] {rule.label} ({days}일 · 토·공휴일 제외)
                      </option>
                    );
                  })}
                </select>
                <p className="mt-1 text-[11px] text-slate-500">
                  {FAMILY_EVENT_RULES[input.familyEvent.eventCode].notes}
                </p>
              </div>

              <div>
                <label htmlFor="family-start-date" className="mb-1.5 block text-xs font-semibold text-slate-700">
                  사유 발생일 / 휴가 시작일
                </label>
                <input
                  id="family-start-date"
                  type="date"
                  value={input.familyEvent.startDate}
                  onChange={(e) =>
                    setInput((prev) => ({
                      ...prev,
                      familyEvent: { ...prev.familyEvent, startDate: e.target.value },
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="family-remote-days" className="mb-1.5 block text-xs font-semibold text-slate-700">
                  원격지 왕복 가산일수 (선택)
                </label>
                <select
                  id="family-remote-days"
                  value={input.familyEvent.remoteExtraDays}
                  onChange={(e) =>
                    setInput((prev) => ({
                      ...prev,
                      familyEvent: {
                        ...prev.familyEvent,
                        remoteExtraDays: Number(e.target.value) || 0,
                      },
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                >
                  <option value={0}>가산 없음 (0일)</option>
                  <option value={1}>왕복 1일 가산</option>
                  <option value={2}>왕복 2일 가산 (최대)</option>
                </select>
              </div>
            </fieldset>
          )}

          {/* 3. 출산전후휴가 */}
          {input.category === "maternity" && (
            <fieldset className="space-y-4">
              <legend className="text-xs font-semibold text-slate-700">
                출산 유형 선택 (역일 연속 산입)
              </legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {(Object.keys(MATERNITY_RULES) as MaternityType[]).map((typeKey) => {
                  const rule = MATERNITY_RULES[typeKey];
                  const active = input.maternity.maternityType === typeKey;
                  return (
                    <label
                      key={typeKey}
                      className={`flex cursor-pointer flex-col rounded-xl border p-3 transition-colors ${
                        active
                          ? "border-teal-600 bg-teal-50/70 text-teal-950"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <span className="flex items-center gap-2 text-xs font-semibold">
                        <input
                          type="radio"
                          name="maternityType"
                          value={typeKey}
                          checked={active}
                          onChange={() =>
                            setInput((prev) => ({
                              ...prev,
                              maternity: { ...prev.maternity, maternityType: typeKey },
                            }))
                          }
                          className="accent-teal-700"
                        />
                        {typeKey === "single"
                          ? "단태아 90일"
                          : typeKey === "multiple"
                          ? "다태아 120일"
                          : "미숙아 100일"}
                      </span>
                      <span className="mt-1 pl-5 text-[11px] text-slate-500">
                        출산 후 최소 {rule.minPostDeliveryDays}일 확보
                      </span>
                    </label>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="maternity-start" className="mb-1.5 block text-xs font-semibold text-slate-700">
                    출산전후휴가 시작일
                  </label>
                  <input
                    id="maternity-start"
                    type="date"
                    value={input.maternity.startDate}
                    onChange={(e) =>
                      setInput((prev) => ({
                        ...prev,
                        maternity: { ...prev.maternity, startDate: e.target.value },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="maternity-delivery" className="mb-1.5 block text-xs font-semibold text-slate-700">
                    출산 예정일 (또는 출산일)
                  </label>
                  <input
                    id="maternity-delivery"
                    type="date"
                    value={input.maternity.expectedDeliveryDate}
                    onChange={(e) =>
                      setInput((prev) => ({
                        ...prev,
                        maternity: {
                          ...prev.maternity,
                          expectedDeliveryDate: e.target.value,
                        },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>
            </fieldset>
          )}

          {/* 4. 육아시간 / 모성보호시간 */}
          {input.category === "childcare_maternal_time" && (
            <fieldset className="space-y-4">
              <legend className="text-xs font-semibold text-slate-700">
                시간 단위 특별휴가 구분
              </legend>

              <div className="grid grid-cols-2 gap-2">
                {[
                  {
                    id: "childcare" as const,
                    title: "육아시간",
                    desc: "만 8세·초2 이하 · 36개월 · 1일 2시간",
                  },
                  {
                    id: "maternal_protection" as const,
                    title: "모성보호시간",
                    desc: "임신 중 여성 교원 · 1일 2시간",
                  },
                ].map((opt) => {
                  const active = input.childcareTime.subtype === opt.id;
                  return (
                    <label
                      key={opt.id}
                      className={`flex cursor-pointer flex-col rounded-xl border p-3 transition-colors ${
                        active
                          ? "border-teal-600 bg-teal-50/70 text-teal-950"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <span className="flex items-center gap-2 text-xs font-semibold">
                        <input
                          type="radio"
                          name="timeLeaveSubtype"
                          value={opt.id}
                          checked={active}
                          onChange={() =>
                            setInput((prev) => ({
                              ...prev,
                              childcareTime: { ...prev.childcareTime, subtype: opt.id },
                            }))
                          }
                          className="accent-teal-700"
                        />
                        {opt.title}
                      </span>
                      <span className="mt-1 pl-5 text-[11px] text-slate-500">{opt.desc}</span>
                    </label>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="time-start" className="mb-1.5 block text-xs font-semibold text-slate-700">
                    적용 시작일
                  </label>
                  <input
                    id="time-start"
                    type="date"
                    value={input.childcareTime.startDate}
                    onChange={(e) =>
                      setInput((prev) => ({
                        ...prev,
                        childcareTime: { ...prev.childcareTime, startDate: e.target.value },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
                  />
                </div>

                <div>
                  <label htmlFor="time-days" className="mb-1.5 block text-xs font-semibold text-slate-700">
                    사용 근무일수 (일)
                  </label>
                  <input
                    id="time-days"
                    type="number"
                    min={1}
                    max={60}
                    value={input.childcareTime.requestedDays}
                    onChange={(e) =>
                      setInput((prev) => ({
                        ...prev,
                        childcareTime: {
                          ...prev.childcareTime,
                          requestedDays: Math.max(1, Number(e.target.value) || 1),
                        },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
                  />
                </div>

                <div>
                  <label htmlFor="time-daily-hours" className="mb-1.5 block text-xs font-semibold text-slate-700">
                    1일 사용 시간
                  </label>
                  <select
                    id="time-daily-hours"
                    value={input.childcareTime.dailyHours}
                    onChange={(e) =>
                      setInput((prev) => ({
                        ...prev,
                        childcareTime: {
                          ...prev.childcareTime,
                          dailyHours: Number(e.target.value) || 2,
                        },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                  >
                    <option value={2}>1일 2시간 (최대)</option>
                    <option value={1}>1일 1시간</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="time-pattern" className="mb-1.5 block text-xs font-semibold text-slate-700">
                    사용 형태
                  </label>
                  <select
                    id="time-pattern"
                    value={input.childcareTime.usagePattern}
                    onChange={(e) =>
                      setInput((prev) => ({
                        ...prev,
                        childcareTime: {
                          ...prev.childcareTime,
                          usagePattern: e.target.value as
                            | "late_arrival"
                            | "early_leave"
                            | "outing",
                        },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                  >
                    <option value="early_leave">이른 퇴근 (조퇴 형태)</option>
                    <option value="late_arrival">늦은 출근 (지각 형태)</option>
                    <option value="outing">근무 중 외출 형태</option>
                  </select>
                </div>

                {input.childcareTime.subtype === "childcare" ? (
                  <>
                    <div>
                      <label htmlFor="child-ym" className="mb-1.5 block text-xs font-semibold text-slate-700">
                        대상 자녀 출생 연월 (익명)
                      </label>
                      <input
                        id="child-ym"
                        type="month"
                        value={input.childcareTime.childBirthYearMonth ?? ""}
                        onChange={(e) =>
                          setInput((prev) => ({
                            ...prev,
                            childcareTime: {
                              ...prev.childcareTime,
                              childBirthYearMonth: e.target.value,
                            },
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="used-childcare-months" className="mb-1.5 block text-xs font-semibold text-slate-700">
                        기사용 육아시간 월수 (0~36개월)
                      </label>
                      <input
                        id="used-childcare-months"
                        type="number"
                        min={0}
                        max={36}
                        value={input.childcareTime.usedChildcareMonths ?? 0}
                        onChange={(e) =>
                          setInput((prev) => ({
                            ...prev,
                            childcareTime: {
                              ...prev.childcareTime,
                              usedChildcareMonths: Math.max(
                                0,
                                Math.min(36, Number(e.target.value) || 0)
                              ),
                            },
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
                      />
                    </div>
                  </>
                ) : (
                  <div className="sm:col-span-2">
                    <label htmlFor="pregnancy-weeks" className="mb-1.5 block text-xs font-semibold text-slate-700">
                      현재 임신 주수 (주)
                    </label>
                    <input
                      id="pregnancy-weeks"
                      type="number"
                      min={1}
                      max={42}
                      value={input.childcareTime.pregnancyWeeks ?? 20}
                      onChange={(e) =>
                        setInput((prev) => ({
                          ...prev,
                          childcareTime: {
                            ...prev.childcareTime,
                            pregnancyWeeks: Math.max(1, Math.min(42, Number(e.target.value) || 1)),
                          },
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                )}

                <div className="sm:col-span-2">
                  <label htmlFor="concurrent-check" className="mb-1.5 block text-xs font-semibold text-slate-700">
                    같은 날 타 복무·근무 병행 여부 점검
                  </label>
                  <select
                    id="concurrent-check"
                    value={input.childcareTime.concurrentCheck ?? "none"}
                    onChange={(e) =>
                      setInput((prev) => ({
                        ...prev,
                        childcareTime: {
                          ...prev.childcareTime,
                          concurrentCheck: e.target.value as
                            | "none"
                            | "overtime"
                            | "local_trip"
                            | "annual_half_day",
                        },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                  >
                    <option value="none">병행 없음 (단독 사용)</option>
                    <option value="overtime">같은 날 초과근무(시간외근무) 병행 확인</option>
                    <option value="local_trip">같은 날 관내 출장 병행 확인</option>
                    <option value="annual_half_day">같은 날 연가(조퇴·반일) 병행 확인</option>
                  </select>
                </div>
              </div>
            </fieldset>
          )}

          {/* 5. 일반병가 / 공무상병가 / 공가 */}
          {input.category === "sick_official" && (
            <fieldset className="space-y-4">
              <legend className="text-xs font-semibold text-slate-700">
                병가 · 공가 유형 선택
              </legend>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {[
                  { id: "general_sick" as const, title: "일반병가", desc: "연 60일 · 6일 초과 진단서" },
                  { id: "official_sick" as const, title: "공무상병가", desc: "연 180일 · 요양승인 연계" },
                  { id: "official_leave" as const, title: "공가", desc: "검진·훈련·투표 등" },
                ].map((opt) => {
                  const active = input.sickOfficial.subtype === opt.id;
                  return (
                    <label
                      key={opt.id}
                      className={`flex cursor-pointer flex-col rounded-xl border p-3 transition-colors ${
                        active
                          ? "border-teal-600 bg-teal-50/70 text-teal-950"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <span className="flex items-center gap-2 text-xs font-semibold">
                        <input
                          type="radio"
                          name="sickOfficialSubtype"
                          value={opt.id}
                          checked={active}
                          onChange={() =>
                            setInput((prev) => ({
                              ...prev,
                              sickOfficial: { ...prev.sickOfficial, subtype: opt.id },
                            }))
                          }
                          className="accent-teal-700"
                        />
                        {opt.title}
                      </span>
                      <span className="mt-1 pl-5 text-[11px] text-slate-500">{opt.desc}</span>
                    </label>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="sick-start" className="mb-1.5 block text-xs font-semibold text-slate-700">
                    시작일
                  </label>
                  <input
                    id="sick-start"
                    type="date"
                    value={input.sickOfficial.startDate}
                    onChange={(e) =>
                      setInput((prev) => ({
                        ...prev,
                        sickOfficial: { ...prev.sickOfficial, startDate: e.target.value },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
                  />
                </div>

                <div>
                  <label htmlFor="sick-days" className="mb-1.5 block text-xs font-semibold text-slate-700">
                    금회 신청 일수 (일)
                  </label>
                  <input
                    id="sick-days"
                    type="number"
                    min={1}
                    max={180}
                    value={input.sickOfficial.requestedDays}
                    onChange={(e) =>
                      setInput((prev) => ({
                        ...prev,
                        sickOfficial: {
                          ...prev.sickOfficial,
                          requestedDays: Math.max(1, Number(e.target.value) || 1),
                        },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
                  />
                </div>

                {input.sickOfficial.subtype === "general_sick" && (
                  <div className="sm:col-span-2">
                    <label htmlFor="sick-used" className="mb-1.5 block text-xs font-semibold text-slate-700">
                      올해 기사용 일반병가 누계 (일)
                    </label>
                    <input
                      id="sick-used"
                      type="number"
                      min={0}
                      max={60}
                      value={input.sickOfficial.usedSickDaysThisYear}
                      onChange={(e) =>
                        setInput((prev) => ({
                          ...prev,
                          sickOfficial: {
                            ...prev.sickOfficial,
                            usedSickDaysThisYear: Math.max(0, Number(e.target.value) || 0),
                          },
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">
                      연 누계 {settings.sickCertificateThresholdDays}일 초과(
                      {settings.sickCertificateThresholdDays + 1}일째)부터 의사 진단서 필수 알림이 활성화됩니다.
                    </p>
                  </div>
                )}

                {input.sickOfficial.subtype === "official_leave" && (
                  <div className="sm:col-span-2">
                    <label htmlFor="official-reason" className="mb-1.5 block text-xs font-semibold text-slate-700">
                      공가 사유 선택
                    </label>
                    <select
                      id="official-reason"
                      value={input.sickOfficial.officialLeaveReason ?? OFFICIAL_LEAVE_REASONS[0]}
                      onChange={(e) =>
                        setInput((prev) => ({
                          ...prev,
                          sickOfficial: {
                            ...prev.sickOfficial,
                            officialLeaveReason: e.target.value,
                          },
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
                    >
                      {OFFICIAL_LEAVE_REASONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </fieldset>
          )}

          {/* 익명 추가 질의 입력 (Stage 1 & 2 전달용) */}
          <div className="border-t border-slate-100 pt-4">
            <label
              htmlFor="custom-scenario-question"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700"
            >
              <MessageSquareText className="h-3.5 w-3.5 text-teal-700" />
              <span>복무요령 추가 실무 질의 (선택 · 실명/학교명/진단명 입력 금지)</span>
            </label>
            <textarea
              id="custom-scenario-question"
              rows={2}
              value={input.customQuestion ?? ""}
              onChange={(e) =>
                setInput((prev) => ({ ...prev, customQuestion: e.target.value }))
              }
              placeholder="예: 육아시간을 사용한 날 관내 출장이나 초과근무가 가능한지 복무요령 원문 조항을 확인해 주세요."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400"
            />
          </div>
        </div>
      </section>

      {/* 미니 달력 타임라인 */}
      <MiniCalendarTimeline
        calcResult={calcResult}
        extraHolidays={settings.extraHolidays}
      />
    </div>
  );
}
