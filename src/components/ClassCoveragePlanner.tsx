import { BookOpenCheck, Plus, Trash2 } from "lucide-react";
import type { ClassCoverageEntry, LeaveCalcResult } from "../types/leaveCalc";

interface ClassCoveragePlannerProps {
  calcResult: LeaveCalcResult;
  coverages: ClassCoverageEntry[];
  onChange: (next: ClassCoverageEntry[]) => void;
}

const METHOD_OPTIONS: Array<{ value: ClassCoverageEntry["method"]; label: string }> = [
  { value: "self_makeup", label: "자체 보강" },
  { value: "colleague_swap", label: "수업 교체" },
  { value: "substitute_teacher", label: "보결·시간강사" },
  { value: "self_study", label: "자율·대체과제" },
];

export function ClassCoveragePlanner({
  calcResult,
  coverages,
  onChange,
}: ClassCoveragePlannerProps) {
  // 복무 기간 중 적용 근무일 목록을 자동 추출
  const leaveDates = calcResult.markedDays
    .filter((d) => d.kind === "leave_applied")
    .map((d) => d.date)
    .slice(0, 30);

  const defaultDate = leaveDates[0] ?? calcResult.startDate;

  const handleAdd = () => {
    onChange([
      ...coverages,
      {
        id: `cov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        date: defaultDate,
        period: "2교시",
        classCode: "3-2 국어",
        method: "colleague_swap",
        planNote: "익주 동일 요일 교체 보강 예정",
      },
    ]);
  };

  const handleUpdate = (id: string, patch: Partial<ClassCoverageEntry>) => {
    onChange(coverages.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const handleRemove = (id: string) => {
    onChange(coverages.filter((c) => c.id !== id));
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-1.5 text-base font-bold text-slate-900">
            <BookOpenCheck className="h-4 w-4 text-teal-700" />
            <span>수업 결·보강 계획 메모 (HWPX 확인서 4번 표 자동 수록)</span>
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            교사·학생 실명 없이 익명 학급·과목 코드만 입력하세요. 입력 시 .hwpx 확인서와 A4 인쇄본에 자동 포함됩니다.
          </p>
        </div>

        <button
          type="button"
          onClick={handleAdd}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <Plus className="h-3.5 w-3.5 text-teal-700" />
          시수 추가
        </button>
      </div>

      {coverages.length === 0 ? (
        <div className="mt-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-4 text-xs text-slate-500">
          등록된 수업 결·보강 계획이 없습니다. 수업일 중 복무 신청이라면 우측 상단{" "}
          <strong className="font-semibold text-slate-700">시수 추가</strong> 버튼을 눌러 결·보강 메모를 작성해 두세요.
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          {coverages.map((cov) => (
            <div
              key={cov.id}
              className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-12"
            >
              <div className="sm:col-span-3">
                <label className="sr-only" htmlFor={`cov-date-${cov.id}`}>
                  일자
                </label>
                {leaveDates.length > 0 ? (
                  <select
                    id={`cov-date-${cov.id}`}
                    value={cov.date}
                    onChange={(e) => handleUpdate(cov.id, { date: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs tabular-nums"
                  >
                    {leaveDates.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id={`cov-date-${cov.id}`}
                    type="date"
                    value={cov.date}
                    onChange={(e) => handleUpdate(cov.id, { date: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs tabular-nums"
                  />
                )}
              </div>

              <div className="sm:col-span-2">
                <input
                  type="text"
                  aria-label="교시"
                  value={cov.period}
                  onChange={(e) => handleUpdate(cov.id, { period: e.target.value })}
                  placeholder="예: 2교시"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                />
              </div>

              <div className="sm:col-span-2">
                <input
                  type="text"
                  aria-label="학급 및 과목 익명 코드"
                  value={cov.classCode}
                  onChange={(e) => handleUpdate(cov.id, { classCode: e.target.value })}
                  placeholder="예: 3-2 국어"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                />
              </div>

              <div className="sm:col-span-2">
                <select
                  aria-label="결보강 조치 유형"
                  value={cov.method}
                  onChange={(e) =>
                    handleUpdate(cov.id, {
                      method: e.target.value as ClassCoverageEntry["method"],
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                >
                  {METHOD_OPTIONS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5 sm:col-span-3">
                <input
                  type="text"
                  aria-label="세부 보강 계획"
                  value={cov.planNote}
                  onChange={(e) => handleUpdate(cov.id, { planNote: e.target.value })}
                  placeholder="보강 일시·대체 메모"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => handleRemove(cov.id)}
                  aria-label="시수 항목 삭제"
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
