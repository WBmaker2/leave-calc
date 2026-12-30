import { useEffect, useMemo, useState } from "react";
import { ArrowRightCircle, Check, Clock, Copy, Plus, Trash2 } from "lucide-react";
import {
  convertTimeLeaveEntries,
  formatMinutesKorean,
  type TimeLeaveEntry,
} from "../services/calc/timeLeaveConverter";
import {
  loadTimeLeaveEntries,
  saveTimeLeaveEntries,
} from "../services/storage/leaveDb";

interface TimeLeaveConverterCardProps {
  defaultDate: string;
  onApplyToAnnualUsed?: (decimalDays: number) => void;
  onApplyToSickUsed?: (decimalDays: number) => void;
}

const KIND_LABELS: Record<TimeLeaveEntry["kind"], string> = {
  late: "지각",
  early_leave: "조퇴",
  outing: "외출",
};

export function TimeLeaveConverterCard({
  defaultDate,
  onApplyToAnnualUsed,
  onApplyToSickUsed,
}: TimeLeaveConverterCardProps) {
  const [entries, setEntries] = useState<TimeLeaveEntry[]>([
    {
      id: "sample-1",
      date: defaultDate,
      kind: "early_leave",
      startTime: "14:30",
      endTime: "16:30",
      excludeLunch: true,
    },
    {
      id: "sample-2",
      date: defaultDate,
      kind: "outing",
      startTime: "11:00",
      endTime: "14:00",
      excludeLunch: true,
    },
  ]);
  const [hydrated, setHydrated] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copiedDraft, setCopiedDraft] = useState(false);

  useEffect(() => {
    void loadTimeLeaveEntries().then((saved) => {
      if (saved && saved.length > 0) {
        setEntries(saved);
      }
      setHydrated(true);
    });
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    void saveTimeLeaveEntries(entries);
  }, [entries, hydrated]);

  const summary = useMemo(() => convertTimeLeaveEntries(entries), [entries]);

  const neisTimeDraft = useMemo(() => {
    if (summary.items.length === 0) return "";
    const detail = summary.items
      .map(
        (it) =>
          `${KIND_LABELS[it.kind]} ${it.startTime}~${it.endTime}(${it.formattedDuration})`
      )
      .join(", ");
    return `개인 용무로 인한 시간 단위 복무 신청 [${detail} / 누계 ${summary.formattedLabel}]`;
  }, [summary]);

  const handleAdd = () => {
    setEntries((prev) => [
      ...prev,
      {
        id: `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        date: defaultDate,
        kind: "early_leave",
        startTime: "15:00",
        endTime: "16:30",
        excludeLunch: true,
      },
    ]);
  };

  const handleUpdate = (id: string, patch: Partial<TimeLeaveEntry>) => {
    setEntries((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const handleRemove = (id: string) => {
    setEntries((prev) => prev.filter((item) => item.id !== id));
  };

  const handleCopyDraft = async () => {
    if (!neisTimeDraft) return;
    try {
      await navigator.clipboard.writeText(neisTimeDraft);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = neisTimeDraft;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopiedDraft(true);
    setTimeout(() => setCopiedDraft(false), 1800);
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-1.5 text-base font-bold text-slate-900">
            <Clock className="h-4 w-4 text-teal-700" />
            <span>지각·조퇴·외출 시간 누계 환산기 (8시간 = 1일)</span>
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            자동 로컬 저장 · 점심시간(12:00~13:00) 자동 공제 · 연가/병가 시뮬레이터 즉시 연동
          </p>
        </div>

        <button
          type="button"
          onClick={handleAdd}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <Plus className="h-3.5 w-3.5 text-teal-700" />
          항목 추가
        </button>
      </div>

      {/* 환산 요약 카드 */}
      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div className="rounded-xl border border-teal-200 bg-teal-50/60 px-3.5 py-3">
          <div className="text-[11px] font-medium text-slate-600">누계 환산 일수</div>
          <div className="mt-1 text-base font-bold text-teal-900 tabular-nums">
            {summary.equivalentDays}일 {summary.remainingHours}시간{" "}
            {summary.remainingMinutes > 0 ? `${summary.remainingMinutes}분` : ""}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
            소수 환산 약 {summary.decimalDays}일
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3">
          <div className="text-[11px] font-medium text-slate-600">총 차감 근무시간</div>
          <div className="mt-1 text-base font-bold text-slate-900 tabular-nums">
            {formatMinutesKorean(summary.totalMinutes)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
            점심시간 중복분 자동 제외
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3">
          <div className="text-[11px] font-medium text-slate-600">다음 1일 차감까지</div>
          <div className="mt-1 text-base font-bold text-slate-900 tabular-nums">
            {summary.nextFullDayRemainingMinutes === 0
              ? "딱 맞음 (0분)"
              : formatMinutesKorean(summary.nextFullDayRemainingMinutes)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            8시간(480분) 단위 1일 공제
          </div>
        </div>
      </div>

      {/* 시뮬레이터 원클릭 연동 바 */}
      <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
        {onApplyToAnnualUsed && (
          <button
            type="button"
            onClick={() => {
              onApplyToAnnualUsed(summary.decimalDays);
              setFeedback(
                `환산 일수(${summary.decimalDays}일)를 연가 기사용 일수에 반영했습니다.`
              );
              setTimeout(() => setFeedback(null), 2500);
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
          >
            <ArrowRightCircle className="h-3.5 w-3.5" />
            <span>연가 기사용에 반영 ({summary.decimalDays}일)</span>
          </button>
        )}
        {onApplyToSickUsed && (
          <button
            type="button"
            onClick={() => {
              onApplyToSickUsed(summary.decimalDays);
              setFeedback(
                `환산 일수(${summary.decimalDays}일)를 일반병가 기사용 누계에 반영했습니다.`
              );
              setTimeout(() => setFeedback(null), 2500);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowRightCircle className="h-3.5 w-3.5 text-teal-700" />
            <span>병가 누계에 반영 ({summary.decimalDays}일)</span>
          </button>
        )}
        <button
          type="button"
          onClick={handleCopyDraft}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          {copiedDraft ? (
            <>
              <Check className="h-3.5 w-3.5 text-teal-700" />
              <span className="text-teal-800">사유 복사됨</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>나이스 시간 사유 복사</span>
            </>
          )}
        </button>
      </div>

      {feedback && (
        <p role="status" className="mt-2 text-xs font-medium text-teal-800">
          {feedback}
        </p>
      )}

      {/* 시간 항목 입력 목록 */}
      <div className="mt-3 space-y-2">
        {summary.items.map((item) => (
          <div
            key={item.id}
            className="grid grid-cols-1 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/50 p-3 sm:grid-cols-12"
          >
            <div className="sm:col-span-2">
              <label className="sr-only" htmlFor={`kind-${item.id}`}>
                구분
              </label>
              <select
                id={`kind-${item.id}`}
                value={item.kind}
                onChange={(e) =>
                  handleUpdate(item.id, {
                    kind: e.target.value as TimeLeaveEntry["kind"],
                  })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
              >
                {(Object.keys(KIND_LABELS) as TimeLeaveEntry["kind"][]).map((k) => (
                  <option key={k} value={k}>
                    {KIND_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 sm:col-span-5">
              <input
                type="time"
                aria-label="시작 시각"
                value={item.startTime}
                onChange={(e) => handleUpdate(item.id, { startTime: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs tabular-nums"
              />
              <span className="text-xs text-slate-400">~</span>
              <input
                type="time"
                aria-label="종료 시각"
                value={item.endTime}
                onChange={(e) => handleUpdate(item.id, { endTime: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs tabular-nums"
              />
            </div>

            <label className="flex items-center gap-1.5 text-[11px] text-slate-600 sm:col-span-2">
              <input
                type="checkbox"
                checked={item.excludeLunch}
                onChange={(e) =>
                  handleUpdate(item.id, { excludeLunch: e.target.checked })
                }
                className="accent-teal-700"
              />
              <span>점심 제외</span>
            </label>

            <div className="flex items-center justify-between gap-2 sm:col-span-3 sm:justify-end">
              <div className="text-right">
                <div className="text-xs font-semibold text-teal-900 tabular-nums">
                  {item.formattedDuration}
                </div>
                {item.lunchDeductedMinutes > 0 && (
                  <div className="text-[10px] text-slate-500">
                    점심 -{item.lunchDeductedMinutes}분 공제
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => handleRemove(item.id)}
                aria-label="시간 항목 삭제"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
