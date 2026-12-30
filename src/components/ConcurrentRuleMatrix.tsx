import { useState } from "react";
import { FileSearch, GitCompareArrows } from "lucide-react";
import {
  CONCURRENT_RULE_MATRIX,
  type ConcurrentRuleEntry,
  type MatrixRuleStatus,
} from "../constants/concurrentRuleMatrix";

interface ConcurrentRuleMatrixProps {
  onAskManualForRule: (entry: ConcurrentRuleEntry) => void;
}

const STATUS_BADGE: Record<
  MatrixRuleStatus,
  { label: string; className: string }
> = {
  allowed: {
    label: "가능",
    className: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
  restricted: {
    label: "조건부 제한",
    className: "border-amber-200 bg-amber-50 text-amber-900",
  },
  prohibited: {
    label: "원칙 불가",
    className: "border-rose-200 bg-rose-50 text-rose-800",
  },
};

export function ConcurrentRuleMatrix({
  onAskManualForRule,
}: ConcurrentRuleMatrixProps) {
  const [filter, setFilter] = useState<MatrixRuleStatus | "all">("all");

  const visibleEntries =
    filter === "all"
      ? CONCURRENT_RULE_MATRIX
      : CONCURRENT_RULE_MATRIX.filter((e) => e.status === filter);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-1.5 text-base font-bold text-slate-900">
            <GitCompareArrows className="h-4 w-4 text-teal-700" />
            <span>복무 병행 가능 여부 매트릭스 (감사 빈출 사례)</span>
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            같은 날 타 복무·초과근무·출장 병행 가능 여부를 즉시 확인하고 PDF 원문으로 교차 검증합니다.
          </p>
        </div>

        <div className="flex flex-wrap gap-1">
          {[
            { id: "all" as const, label: "전체" },
            { id: "prohibited" as const, label: "원칙 불가" },
            { id: "restricted" as const, label: "조건부 제한" },
            { id: "allowed" as const, label: "가능" },
          ].map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setFilter(btn.id)}
              className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                filter === btn.id
                  ? "border-teal-600 bg-teal-50 text-teal-900"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
        {visibleEntries.map((entry) => {
          const badge = STATUS_BADGE[entry.status];
          return (
            <article
              key={entry.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/50 p-3.5"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-xs font-bold text-slate-900">{entry.pairTitle}</h3>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badge.className}`}
                  >
                    {entry.shortVerdict}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                  {entry.principle}
                </p>
                <p className="mt-1.5 text-[11px] text-slate-500">
                  점검 포인트: {entry.auditCheckpoint}
                </p>
              </div>

              <div className="mt-3 border-t border-slate-200/80 pt-2.5">
                <button
                  type="button"
                  onClick={() => onAskManualForRule(entry)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-teal-800 hover:text-teal-950"
                >
                  <FileSearch className="h-3.5 w-3.5" />
                  <span>질의창에 불러와 PDF 원문 확인</span>
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
