import { useState } from "react";
import { Check, Copy, History, RotateCcw, Trash2 } from "lucide-react";
import { formatKoreanDate } from "../services/calc/leaveRuleCalculator";
import type { AuditHistoryEntry } from "../types/leaveCalc";

interface AuditHistoryDrawerProps {
  entries: AuditHistoryEntry[];
  onLoadEntry: (entry: AuditHistoryEntry) => void;
  onDeleteEntry: (id: string) => void;
  onClearAll: () => void;
}

export function AuditHistoryDrawer({
  entries,
  onLoadEntry,
  onDeleteEntry,
  onClearAll,
}: AuditHistoryDrawerProps) {
  const [copiedSummary, setCopiedSummary] = useState(false);

  const handleCopyBatchSummary = async () => {
    const lines = entries.map((item, idx) => {
      const r = item.calcResult;
      return `${idx + 1}. [${r.categoryLabel}] ${r.subtypeLabel} | ${formatKoreanDate(r.startDate)}~${formatKoreanDate(r.endDate)} (${r.appliedDays}일, 복귀 ${formatKoreanDate(r.returnToWorkDate)}) | ${r.holidayRuleLabel}`;
    });
    const text = `[LeaveCalc 복무 일괄 검토 요약 (${entries.length}건)]\n${lines.join("\n")}`;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 1800);
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-1.5 text-base font-bold text-slate-900">
            <History className="h-4 w-4 text-teal-700" />
            <span>검토 이력 &amp; 복무담당자 일괄 요약 ({entries.length}/30)</span>
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            IndexedDB 로컬에 익명 검토 건을 저장해 언제든 불러오거나 일괄 요약 텍스트로 복사할 수 있습니다.
          </p>
        </div>

        {entries.length > 0 && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopyBatchSummary}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {copiedSummary ? (
                <>
                  <Check className="h-3.5 w-3.5 text-teal-700" />
                  <span className="text-teal-800">일괄 요약 복사됨</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>전체 일괄 요약 복사</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClearAll}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
            >
              전체 비우기
            </button>
          </div>
        )}
      </div>

      {entries.length === 0 ? (
        <div className="mt-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-4 text-xs text-slate-500">
          아직 저장된 검토 이력이 없습니다. 우측 결과 패널에서{" "}
          <strong className="font-semibold text-slate-700">검토 이력에 저장</strong> 버튼을 누르면 이곳에 누적됩니다.
        </div>
      ) : (
        <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">
          {entries.map((entry) => (
            <li
              key={entry.id}
              className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded bg-teal-50 px-1.5 py-0.5 text-[11px] font-semibold text-teal-800">
                    {entry.calcResult.categoryLabel}
                  </span>
                  <span className="font-semibold text-slate-800">
                    {entry.calcResult.subtypeLabel}
                  </span>
                  {entry.aiAudit && (
                    <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-800">
                      AI 근거 포함
                    </span>
                  )}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                  {formatKoreanDate(entry.calcResult.startDate)} ~{" "}
                  {formatKoreanDate(entry.calcResult.endDate)} ({entry.calcResult.appliedDays}일) ·
                  저장 {entry.savedAt.slice(0, 16).replace("T", " ")}
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onLoadEntry(entry)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3 w-3 text-teal-700" />
                  불러오기
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteEntry(entry.id)}
                  aria-label="검토 이력 삭제"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
