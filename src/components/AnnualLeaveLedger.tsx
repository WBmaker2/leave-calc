import { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Download,
  FileDown,
  FileSpreadsheet,
  Trash2,
  Upload,
} from "lucide-react";
import { formatKoreanDate } from "../services/calc/leaveRuleCalculator";
import {
  downloadBatchCsv,
  downloadBatchSummaryHwpx,
} from "../services/export/batchReportExporter";
import type { AnnualLedgerRecord } from "../types/leaveCalc";

interface AnnualLeaveLedgerProps {
  records: AnnualLedgerRecord[];
  regionName: string;
  annualEntitlementDays: number;
  sickCertThresholdDays: number;
  onDeleteRecord: (id: string) => void;
  onReplaceAll: (records: AnnualLedgerRecord[]) => Promise<void>;
}

export function AnnualLeaveLedger({
  records,
  regionName,
  annualEntitlementDays,
  sickCertThresholdDays,
  onDeleteRecord,
  onReplaceAll,
}: AnnualLeaveLedgerProps) {
  const currentYear = new Date().getFullYear();
  const availableYears = useMemo(() => {
    const yrs = new Set<number>([currentYear, 2026]);
    for (const r of records) yrs.add(r.year);
    return Array.from(yrs).sort((a, b) => b - a);
  }, [records, currentYear]);

  const [selectedYear, setSelectedYear] = useState<number>(
    records[0]?.year ?? currentYear
  );
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement>(null);

  const yearRecords = useMemo(
    () => records.filter((r) => r.year === selectedYear),
    [records, selectedYear]
  );

  const stats = useMemo(() => {
    let annualUsed = 0;
    let generalSickUsed = 0;
    let familyCarePaid = 0;
    let familyCareTotal = 0;
    let specialTotal = 0;
    const monthlyDays = Array.from({ length: 12 }, () => 0);

    for (const rec of yearRecords) {
      const mIdx = Math.max(0, Math.min(11, Number(rec.startDate.slice(5, 7)) - 1));
      monthlyDays[mIdx] += rec.appliedDays;

      if (rec.category === "annual") annualUsed += rec.appliedDays;
      else if (rec.category === "sick_official" && rec.categoryLabel === "일반병가") {
        generalSickUsed += rec.appliedDays;
      } else if (rec.category === "family_care") {
        familyCarePaid += rec.paidDays ?? 0;
        familyCareTotal += rec.appliedDays;
      } else {
        specialTotal += rec.appliedDays;
      }
    }

    return {
      annualUsed,
      generalSickUsed,
      familyCarePaid,
      familyCareTotal,
      specialTotal,
      monthlyDays,
      maxMonthly: Math.max(1, ...monthlyDays),
    };
  }, [yearRecords]);

  const handleExportJson = () => {
    const payload = {
      app: "LeaveCalc",
      version: 4,
      exportedAt: new Date().toISOString(),
      records,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `LeaveCalc_복무장부백업_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatusMsg("익명 복무 장부 JSON 백업 파일을 저장했습니다.");
    setTimeout(() => setStatusMsg(null), 2500);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as {
        records?: AnnualLedgerRecord[];
      };
      if (!Array.isArray(parsed.records)) {
        throw new Error("유효한 LeaveCalc 백업 JSON 형식이 아닙니다.");
      }
      await onReplaceAll(parsed.records);
      setStatusMsg(`백업에서 ${parsed.records.length}건의 복무 장부를 복원했습니다.`);
      setTimeout(() => setStatusMsg(null), 3000);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "백업 복원 오류");
    }
  };

  const handleExportCsv = () => {
    const file = downloadBatchCsv(
      yearRecords.map((r) => ({
        categoryLabel: r.categoryLabel,
        subtypeLabel: r.subtypeLabel,
        startDate: r.startDate,
        endDate: r.endDate,
        appliedDays: r.appliedDays,
        note: r.note ?? "",
      })),
      `연간복무장부_${selectedYear}`
    );
    setStatusMsg(`엑셀 호환 CSV(${file})를 저장했습니다.`);
    setTimeout(() => setStatusMsg(null), 2500);
  };

  const handleExportHwpx = async () => {
    const file = await downloadBatchSummaryHwpx({
      title: `${selectedYear}년 교원 개인 복무 누적 요약표`,
      regionName,
      rows: yearRecords.map((r) => ({
        categoryLabel: r.categoryLabel,
        subtypeLabel: r.subtypeLabel,
        startDate: r.startDate,
        endDate: r.endDate,
        appliedDays: r.appliedDays,
        note: r.note ?? "",
      })),
      filePrefix: `연간복무장부_${selectedYear}`,
    });
    setStatusMsg(`통합 HWPX 요약표(${file})를 저장했습니다.`);
    setTimeout(() => setStatusMsg(null), 2500);
  };

  const sickOverCert = stats.generalSickUsed > sickCertThresholdDays;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-1.5 text-base font-bold text-slate-900">
            <BarChart3 className="h-4 w-4 text-teal-700" />
            <span>연간 개인 복무 장부 (Zero-PII 로컬 누적)</span>
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            올해 누적 연가·일반병가(6일 진단서 임계선)·가족돌봄을 한눈에 추적하고 JSON 백업/엑셀 출력합니다.
          </p>
        </div>

        <select
          aria-label="조회 연도 선택"
          value={selectedYear}
          onChange={(e) => setSelectedYear(Number(e.target.value))}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 tabular-nums"
        >
          {availableYears.map((y) => (
            <option key={y} value={y}>
              {y}년
            </option>
          ))}
        </select>
      </div>

      {/* 4대 연간 한도 게이지 */}
      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700">연가 누적</span>
            <span className="font-bold text-teal-900 tabular-nums">
              {stats.annualUsed}일 / {annualEntitlementDays}일
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-teal-600 transition-all"
              style={{
                width: `${Math.min(
                  100,
                  (stats.annualUsed / Math.max(1, annualEntitlementDays)) * 100
                )}%`,
              }}
            />
          </div>
        </div>

        <div
          className={`rounded-xl border p-3 ${
            sickOverCert
              ? "border-rose-200 bg-rose-50/70"
              : "border-slate-200 bg-slate-50/70"
          }`}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1 font-semibold text-slate-700">
              일반병가 (진단서 {sickCertThresholdDays}일선)
              {sickOverCert && <AlertTriangle className="h-3.5 w-3.5 text-rose-600" />}
            </span>
            <span
              className={`font-bold tabular-nums ${
                sickOverCert ? "text-rose-700" : "text-slate-900"
              }`}
            >
              {stats.generalSickUsed}일 / 60일
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
            <div
              className={`h-full rounded-full transition-all ${
                sickOverCert ? "bg-rose-600" : "bg-amber-500"
              }`}
              style={{
                width: `${Math.min(100, (stats.generalSickUsed / 60) * 100)}%`,
              }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700">가족돌봄휴가</span>
            <span className="font-bold text-slate-900 tabular-nums">
              총 {stats.familyCareTotal}일 / 10일 (유급 {stats.familyCarePaid}일)
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-sky-600 transition-all"
              style={{ width: `${Math.min(100, (stats.familyCareTotal / 10) * 100)}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700">경조사·출산·특별·연수</span>
            <span className="font-bold text-slate-900 tabular-nums">
              누계 {stats.specialTotal}일 ({yearRecords.length}건)
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500">
            우측 결과 패널의 ‘복무 장부에 기록’ 버튼으로 누적합니다.
          </p>
        </div>
      </div>

      {/* 12개월 월별 분포 히트맵 */}
      <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/50 p-3">
        <div className="mb-2 text-xs font-semibold text-slate-700">
          {selectedYear}년 월별 복무 사용 분포 (일)
        </div>
        <div className="grid grid-cols-12 items-end gap-1.5 pt-2">
          {stats.monthlyDays.map((days, idx) => {
            const pct = days > 0 ? Math.max(16, Math.round((days / stats.maxMonthly) * 100)) : 4;
            return (
              <div key={idx} className="flex flex-col items-center gap-1">
                <span className="text-[10px] text-slate-500 tabular-nums">
                  {days > 0 ? days : ""}
                </span>
                <div className="flex h-12 w-full items-end rounded bg-slate-200/70 p-0.5">
                  <div
                    className={`w-full rounded-sm transition-all ${
                      days > 0 ? "bg-teal-600" : "bg-transparent"
                    }`}
                    style={{ height: `${pct}%` }}
                  />
                </div>
                <span className="text-[10px] font-medium text-slate-600 tabular-nums">
                  {idx + 1}월
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* 백업/복원 & 다건 출력 바 */}
      <div className="mt-4 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          disabled={yearRecords.length === 0}
          onClick={handleExportCsv}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <FileSpreadsheet className="h-3.5 w-3.5 text-teal-700" />
          <span>엑셀 CSV</span>
        </button>
        <button
          type="button"
          disabled={yearRecords.length === 0}
          onClick={handleExportHwpx}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <FileDown className="h-3.5 w-3.5 text-teal-700" />
          <span>통합 HWPX</span>
        </button>
        <button
          type="button"
          onClick={handleExportJson}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <Download className="h-3.5 w-3.5 text-slate-600" />
          <span>JSON 백업</span>
        </button>
        <input
          ref={importRef}
          type="file"
          accept="application/json,.json"
          onChange={handleImportJson}
          className="sr-only"
        />
        <button
          type="button"
          onClick={() => importRef.current?.click()}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <Upload className="h-3.5 w-3.5 text-slate-600" />
          <span>백업 복원</span>
        </button>
      </div>

      {statusMsg && (
        <p role="status" className="mt-2 text-xs font-medium text-teal-800">
          {statusMsg}
        </p>
      )}

      {/* 장부 기록 목록 */}
      {yearRecords.length === 0 ? (
        <div className="mt-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-4 text-xs text-slate-500">
          {selectedYear}년 기록된 복무가 없습니다. 우측 결과 패널에서{" "}
          <strong className="font-semibold text-slate-700">복무 장부에 기록</strong> 버튼을 눌러 연간 사용 현황을 쌓아 보세요.
        </div>
      ) : (
        <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">
          {yearRecords.map((rec) => (
            <li
              key={rec.id}
              className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded bg-teal-50 px-1.5 py-0.5 text-[11px] font-semibold text-teal-800">
                    {rec.categoryLabel}
                  </span>
                  <span className="font-medium text-slate-800">{rec.subtypeLabel}</span>
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                  {formatKoreanDate(rec.startDate)} ~ {formatKoreanDate(rec.endDate)} ·{" "}
                  {rec.appliedDays}일
                </div>
              </div>
              <button
                type="button"
                onClick={() => onDeleteRecord(rec.id)}
                aria-label="복무 장부 항목 삭제"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
