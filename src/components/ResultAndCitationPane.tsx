import { useState } from "react";
import {
  AlertTriangle,
  Banknote,
  BarChart3,
  BookmarkPlus,
  BookMarked,
  CalendarPlus,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  FileDown,
  FileSearch,
  Info,
  Loader2,
  Printer,
  Scale,
  Share2,
  ShieldAlert,
  Terminal,
} from "lucide-react";
import { formatKoreanDate } from "../services/calc/leaveRuleCalculator";
import { downloadLeaveConfirmHwpx } from "../services/export/leaveConfirmHwpxBuilder";
import { downloadLeaveIcs } from "../services/export/leaveIcsExporter";
import type { AuditPipelineProgress } from "../services/gemini/leaveAuditPipeline";
import type {
  ClassCoverageEntry,
  CombinedAiAuditResult,
  CustomRuleSettings,
  LeaveCalcResult,
  ManualVaultRecord,
} from "../types/leaveCalc";

interface ResultAndCitationPaneProps {
  calcResult: LeaveCalcResult;
  settings: CustomRuleSettings;
  apiKey: string;
  vault: ManualVaultRecord | null;
  classCoverages: ClassCoverageEntry[];
  auditResult: CombinedAiAuditResult | null;
  isAuditStale: boolean;
  auditProgress: AuditPipelineProgress | null;
  auditError: string | null;
  onRunAiAudit: () => void;
  onOpenSettings: () => void;
  onGetShareUrl: () => string;
  onSaveHistory: () => Promise<void>;
  onRecordLedger: () => Promise<void>;
}

const CONCURRENT_BADGE_META: Record<
  string,
  { label: string; className: string }
> = {
  allowed: {
    label: "병행 가능",
    className: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
  restricted: {
    label: "조건부 제한",
    className: "border-amber-200 bg-amber-50 text-amber-900",
  },
  prohibited: {
    label: "병행 불가",
    className: "border-rose-200 bg-rose-50 text-rose-800",
  },
  not_applicable: {
    label: "해당 없음",
    className: "border-slate-200 bg-slate-50 text-slate-700",
  },
  unverified: {
    label: "문서 확인 필요",
    className: "border-slate-200 bg-slate-50 text-slate-600",
  },
};

const COVERAGE_METHOD_LABELS: Record<ClassCoverageEntry["method"], string> = {
  self_makeup: "자체 보강",
  colleague_swap: "수업 교체",
  substitute_teacher: "보결·강사",
  self_study: "자율·대체과제",
};

export function ResultAndCitationPane({
  calcResult,
  settings,
  apiKey,
  vault,
  classCoverages,
  auditResult,
  isAuditStale,
  auditProgress,
  auditError,
  onRunAiAudit,
  onOpenSettings,
  onGetShareUrl,
  onSaveHistory,
  onRecordLedger,
}: ResultAndCitationPaneProps) {
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [copiedShare, setCopiedShare] = useState(false);
  const [savedHistory, setSavedHistory] = useState(false);
  const [savedLedger, setSavedLedger] = useState(false);
  const [checkedDocs, setCheckedDocs] = useState<Record<string, boolean>>({});
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const isRunningAudit = auditProgress !== null && auditProgress.stage !== "done";

  const activeDrafts =
    auditResult && !isAuditStale && auditResult.stage2.neisDrafts.length > 0
      ? auditResult.stage2.neisDrafts.map((d) => ({
          label: `${d.style} (AI 검산 반영)`,
          text: d.reasonText,
        }))
      : calcResult.offlineNeisDrafts;

  const activeChecklist =
    auditResult && !isAuditStale && auditResult.stage2.finalChecklist.length > 0
      ? auditResult.stage2.finalChecklist
      : calcResult.requiredDocuments.map((doc) => ({
          item: doc,
          required: true,
          note: "",
        }));

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }
  };

  const handleCopy = async (text: string, idx: number) => {
    await copyText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1800);
  };

  const handleCopyShareLink = async () => {
    const shareUrl = onGetShareUrl();
    await copyText(shareUrl);
    setCopiedShare(true);
    setExportStatus("개인정보가 제외된 익명 검토 링크를 클립보드에 복사했습니다.");
    setTimeout(() => {
      setCopiedShare(false);
      setExportStatus(null);
    }, 2500);
  };

  const handleSaveToHistoryClick = async () => {
    await onSaveHistory();
    setSavedHistory(true);
    setTimeout(() => setSavedHistory(false), 1800);
  };

  const handleRecordLedgerClick = async () => {
    await onRecordLedger();
    setSavedLedger(true);
    setTimeout(() => setSavedLedger(false), 1800);
  };

  const handleDownloadHwpx = async () => {
    try {
      const fileName = await downloadLeaveConfirmHwpx({
        calcResult,
        settings,
        aiAudit: isAuditStale ? null : auditResult,
        classCoverages,
        generatedAtIso: new Date().toISOString(),
      });
      setExportStatus(
        `복무 검토 확인서(${fileName})를 저장했습니다.${
          classCoverages.length > 0 ? ` (결·보강 ${classCoverages.length}건 포함)` : ""
        }`
      );
      setTimeout(() => setExportStatus(null), 3200);
    } catch (err) {
      setExportStatus(
        `HWPX 생성 오류: ${err instanceof Error ? err.message : "알 수 없는 오류"}`
      );
    }
  };

  const handleDownloadIcs = () => {
    const fileName = downloadLeaveIcs(calcResult);
    setExportStatus(`개인 복무 일정(${fileName})을 저장했습니다.`);
    setTimeout(() => setExportStatus(null), 3000);
  };

  const handlePrintPdf = () => {
    window.print();
  };

  return (
    <div className="print-sheet space-y-4">
      {/* A4 인쇄(PDF) 전용 공문서 헤더 */}
      <div className="print-only border-b-2 border-slate-900 pb-3">
        <h1 className="text-center text-xl font-bold text-slate-900">
          교원 복무 법정 일수 검토 확인서
        </h1>
        <p className="mt-1 text-center text-xs text-slate-600">
          적용 기준: {settings.regionName} · 개인정보 비포함(익명 검토본)
        </p>
      </div>

      {/* Layer 1: 오프라인 로컬 결정론적 산정 결과 */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              법정 일수 산정 결과
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {formatKoreanDate(calcResult.startDate)} ~{" "}
              {formatKoreanDate(calcResult.endDate)} · 복귀{" "}
              {formatKoreanDate(calcResult.returnToWorkDate)}
            </p>
          </div>
          <div className="no-print flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopyShareLink}
              title="개인정보가 제외된 익명 시뮬레이션 URL 복사 (쿨메신저·이메일 공유용)"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
            >
              {copiedShare ? (
                <>
                  <Check className="h-3 w-3 text-teal-700" />
                  <span className="text-teal-800">링크 복사됨</span>
                </>
              ) : (
                <>
                  <Share2 className="h-3 w-3 text-teal-700" />
                  <span>익명 공유 링크</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleRecordLedgerClick}
              className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-900 hover:bg-teal-100"
            >
              {savedLedger ? (
                <>
                  <Check className="h-3 w-3 text-teal-700" />
                  <span>장부 기록됨</span>
                </>
              ) : (
                <>
                  <BarChart3 className="h-3 w-3 text-teal-700" />
                  <span>복무 장부에 기록</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleSaveToHistoryClick}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
            >
              {savedHistory ? (
                <>
                  <Check className="h-3 w-3 text-teal-700" />
                  <span className="text-teal-800">이력 저장됨</span>
                </>
              ) : (
                <>
                  <BookmarkPlus className="h-3 w-3 text-teal-700" />
                  <span>검토 이력에 저장</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* 핵심 지표 3칸 */}
        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {calcResult.metrics.map((metric) => {
            const boxStyle =
              metric.emphasis === "danger"
                ? "border-rose-200 bg-rose-50/70"
                : metric.emphasis === "warning"
                ? "border-amber-200 bg-amber-50/70"
                : metric.emphasis === "primary"
                ? "border-teal-200 bg-teal-50/60"
                : "border-slate-200 bg-slate-50/70";
            const valueStyle =
              metric.emphasis === "danger"
                ? "text-rose-800"
                : metric.emphasis === "warning"
                ? "text-amber-900"
                : metric.emphasis === "primary"
                ? "text-teal-900"
                : "text-slate-900";

            return (
              <div
                key={metric.label}
                className={`rounded-xl border px-3.5 py-3 ${boxStyle}`}
              >
                <div className="text-[11px] font-medium text-slate-600">
                  {metric.label}
                </div>
                <div
                  className={`mt-1 text-base font-bold tracking-tight tabular-nums ${valueStyle}`}
                >
                  {metric.value}
                </div>
                {metric.hint && (
                  <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                    {metric.hint}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* 경고 · 필수 알림 */}
        {calcResult.warnings.length > 0 && (
          <div className="mt-4 space-y-2">
            {calcResult.warnings.map((w, i) => {
              const isCritical = w.level === "critical";
              const isWarning = w.level === "warning";
              return (
                <div
                  key={`${w.title}-${i}`}
                  role={isCritical ? "alert" : "status"}
                  className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs ${
                    isCritical
                      ? "border-rose-200 bg-rose-50 text-rose-900"
                      : isWarning
                      ? "border-amber-200 bg-amber-50 text-amber-900"
                      : "border-sky-200 bg-sky-50 text-sky-900"
                  }`}
                >
                  {isCritical ? (
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  ) : isWarning ? (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  ) : (
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
                  )}
                  <div className="leading-relaxed">
                    <p className="font-semibold">{w.title}</p>
                    <p className="mt-0.5 opacity-90">{w.detail}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* 연도 경계(12월~1월) 자동 분할 표 */}
        {calcResult.yearSplitBreakdown && calcResult.yearSplitBreakdown.length >= 2 && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
            <h3 className="text-xs font-bold text-amber-950">
              연도 경계 자동 분할 내역 (나이스 연도별 분리 상신용)
            </h3>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {calcResult.yearSplitBreakdown.map((seg, i) => (
                <div
                  key={seg.year}
                  className="rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs"
                >
                  <div className="font-semibold text-slate-900 tabular-nums">
                    {i + 1}건 · {seg.year}년 귀속 ({seg.appliedDays}일)
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
                    {formatKoreanDate(seg.startDate)} ~ {formatKoreanDate(seg.endDate)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 산정 공식 상세 */}
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-3">
          <h3 className="text-xs font-semibold text-slate-700">
            산정 근거 및 계산 내역
          </h3>
          <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-slate-600">
            {calcResult.formulaBreakdown.map((line, i) => (
              <li key={i} className="flex items-start gap-1.5 tabular-nums">
                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-teal-600" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* 보수·수당 영향 참고 가이드 */}
        {calcResult.payImpactGuide && (
          <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <Banknote className="h-3.5 w-3.5 text-teal-700" />
                <span>보수·수당 영향 참고 가이드</span>
              </h3>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                  calcResult.payImpactGuide.payStatus === "전액 유급"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : calcResult.payImpactGuide.payStatus.includes("무급")
                    ? "border-rose-200 bg-rose-50 text-rose-800"
                    : "border-amber-200 bg-amber-50 text-amber-900"
                }`}
              >
                {calcResult.payImpactGuide.payStatus}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-700">
              <strong className="font-semibold">정액급식비·수당:</strong>{" "}
              {calcResult.payImpactGuide.mealAllowanceImpact}
            </p>
            <p className="mt-0.5 text-xs text-slate-600">
              <strong className="font-semibold">성과상여금 참고:</strong>{" "}
              {calcResult.payImpactGuide.performanceBonusNote}
            </p>
            <ul className="mt-1.5 space-y-0.5 text-[11px] text-slate-500">
              {calcResult.payImpactGuide.keyNotes.map((note, idx) => (
                <li key={idx}>· {note}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Layer 2: Gemini 3.5 Flash-Lite 2단계 분리 파이프라인 */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-1.5 text-base font-bold text-slate-900">
              <FileSearch className="h-4 w-4 text-teal-700" />
              <span>복무요령 원문 근거 확인 &amp; 교차 검산</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Stage 1(PDF 원문 검색 단독) → Stage 2(Python 코드 실행 교차 검산)
            </p>
          </div>

          <button
            type="button"
            disabled={isRunningAudit}
            onClick={apiKey ? onRunAiAudit : onOpenSettings}
            className="no-print inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isRunningAudit ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Scale className="h-3.5 w-3.5" />
            )}
            <span>
              {!apiKey
                ? "API 키 연결 후 근거 확인"
                : isRunningAudit
                ? "AI 근거 검색·검산 중..."
                : "복무요령 근거 확인 & 상신 문구 생성"}
            </span>
          </button>
        </div>

        {auditProgress && (
          <div
            role="status"
            aria-live="polite"
            className="mt-3 flex items-center gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs text-teal-900"
          >
            {auditProgress.stage !== "done" ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-teal-700" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-teal-700" />
            )}
            <span>{auditProgress.message}</span>
          </div>
        )}

        {auditError && (
          <div
            role="alert"
            className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800"
          >
            {auditError}
          </div>
        )}

        {isAuditStale && (
          <div className="no-print mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            입력 조건이 변경되었습니다. 최신 조건에 맞는 원문 근거와 검산 결과를 보려면 위 버튼을 다시 실행해 주세요.
          </div>
        )}

        {!auditResult && !isRunningAudit && (
          <div className="mt-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-3.5 text-xs leading-relaxed text-slate-600">
            <p className="font-medium text-slate-800">
              {vault
                ? `색인된 복무요령 서고(${vault.files.length}건)가 준비되어 있습니다.`
                : "오프라인 로컬 계산 결과는 이미 준비되었습니다."}
            </p>
            <p className="mt-1">
              {vault
                ? "상단 버튼을 클릭하면 업로드된 「교원 복무업무 처리요령」 PDF에서 정확한 조항·페이지 출처(file_citation)를 찾고, Python 코드 실행으로 일수를 교차 검산합니다."
                : "복무요령 원문 조항 인용과 교육부 vs 시도 특례 비교가 필요하면 상단 서고에 복무요령 PDF를 업로드한 뒤 실행해 주세요."}
            </p>
          </div>
        )}

        {auditResult && (
          <div className={`mt-4 space-y-3 ${isAuditStale ? "opacity-65" : ""}`}>
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                  <BookMarked className="h-3.5 w-3.5 text-teal-700" />
                  Stage 1 · 복무요령 PDF 원문 판정
                </span>
                <div className="flex items-center gap-1.5">
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                      auditResult.stage1.foundInManual
                        ? "border-teal-200 bg-teal-50 text-teal-800"
                        : "border-slate-200 bg-white text-slate-600"
                    }`}
                  >
                    {auditResult.stage1.foundInManual
                      ? "PDF 근거 확인됨"
                      : "PDF 내 직접 근거 미확인"}
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                      CONCURRENT_BADGE_META[auditResult.stage1.concurrentRuleStatus]
                        ?.className ?? "border-slate-200 bg-white text-slate-700"
                    }`}
                  >
                    {CONCURRENT_BADGE_META[auditResult.stage1.concurrentRuleStatus]
                      ?.label ?? auditResult.stage1.concurrentRuleStatus}
                  </span>
                </div>
              </div>

              <p className="mt-2 text-xs leading-relaxed text-slate-700">
                {auditResult.stage1.manualSummary}
              </p>

              {auditResult.stage1.regionalDiffNote && (
                <div className="mt-2 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-xs text-indigo-950">
                  <strong className="font-semibold">교육부 vs 시도/학교 특례 비교: </strong>
                  {auditResult.stage1.regionalDiffNote}
                </div>
              )}

              {auditResult.stage1.concurrentRuleReason && (
                <p className="mt-1.5 text-xs text-slate-600">
                  <span className="font-semibold text-slate-800">병행 검토: </span>
                  {auditResult.stage1.concurrentRuleReason}
                </p>
              )}

              {auditResult.stage1.excerpts.length > 0 && (
                <div className="mt-3 space-y-2">
                  {auditResult.stage1.excerpts.map((ex, idx) => (
                    <blockquote
                      key={idx}
                      className="rounded-lg border border-slate-200 bg-white p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1 font-semibold text-teal-800">
                        <span>
                          {ex.sourceScope ? `[${ex.sourceScope}] ` : ""}
                          {ex.heading}
                        </span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
                          {ex.articleOrPage}
                        </span>
                      </div>
                      <p className="mt-1.5 leading-relaxed text-slate-700">
                        “{ex.quote}”
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        적용 포인트: {ex.relevanceNote}
                      </p>
                    </blockquote>
                  ))}
                </div>
              )}

              {auditResult.stage1.fileCitations.length > 0 && (
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-200 pt-2">
                  <span className="text-[11px] font-semibold text-slate-600">
                    file_citation 출처:
                  </span>
                  {auditResult.stage1.fileCitations.map((cit, idx) => (
                    <span
                      key={idx}
                      title={cit.sourceExcerpt || cit.fileName}
                      className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-white px-2 py-0.5 text-[11px] text-teal-900"
                    >
                      <span>{cit.fileName}</span>
                      {cit.pageNumber ? (
                        <span className="font-semibold tabular-nums">
                          p.{cit.pageNumber}
                        </span>
                      ) : null}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                  <Terminal className="h-3.5 w-3.5 text-teal-700" />
                  Stage 2 · Python 코드 실행 교차 검산
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                    auditResult.stage2.verificationStatus === "matched"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-amber-200 bg-amber-50 text-amber-900"
                  }`}
                >
                  {auditResult.stage2.verificationStatus === "matched"
                    ? "로컬 계산과 100% 일치"
                    : "세부 확인 권장"}
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-700">
                {auditResult.stage2.crossCheckSummary}
              </p>
              <p className="mt-1 rounded-md bg-white px-2.5 py-1.5 font-mono text-[11px] text-slate-600">
                {auditResult.stage2.codeExecutionSummary} (검산:{" "}
                {auditResult.stage2.computedDaysVerified}일 / 종료{" "}
                {auditResult.stage2.computedEndDateVerified})
              </p>
              {auditResult.stage2.cautionNotes.length > 0 && (
                <ul className="mt-2 space-y-1 text-xs text-slate-600">
                  {auditResult.stage2.cautionNotes.map((note, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-amber-500" />
                      <span>{note}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </section>

      {/* 나이스(NEIS) 상신 사유 + 필수 증빙 + 결·보강 요약 + 출력 */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="flex items-center gap-1.5 text-base font-bold text-slate-900">
          <ClipboardCheck className="h-4 w-4 text-teal-700" />
          <span>나이스(NEIS) 상신 사유 &amp; 필수 증빙</span>
        </h2>

        <div className="mt-3 space-y-2.5">
          {activeDrafts.map((draft, idx) => (
            <div
              key={`${draft.label}-${idx}`}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  {draft.label}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(draft.text, idx)}
                  className="no-print inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                >
                  {copiedIdx === idx ? (
                    <>
                      <Check className="h-3 w-3 text-teal-700" />
                      <span className="text-teal-800">복사됨</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>사유 복사</span>
                    </>
                  )}
                </button>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-800">
                {draft.text}
              </p>
            </div>
          ))}
        </div>

        {/* 증빙 체크리스트 */}
        <div className="mt-4 border-t border-slate-100 pt-3.5">
          <h3 className="text-xs font-semibold text-slate-700">
            상신 전 증빙 서류 체크리스트
          </h3>
          <ul className="mt-2 space-y-1.5">
            {activeChecklist.map((entry, idx) => {
              const key = `${calcResult.category}-${idx}-${entry.item}`;
              const checked = !!checkedDocs[key];
              return (
                <li key={key} className="flex items-start gap-2 text-xs text-slate-700">
                  <input
                    id={key}
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      setCheckedDocs((prev) => ({
                        ...prev,
                        [key]: e.target.checked,
                      }))
                    }
                    className="mt-0.5 h-3.5 w-3.5 accent-teal-700"
                  />
                  <label
                    htmlFor={key}
                    className={`cursor-pointer leading-relaxed ${
                      checked ? "text-slate-400 line-through" : "text-slate-700"
                    }`}
                  >
                    <span className="mr-1 font-semibold text-teal-800">
                      [{entry.required ? "필수" : "권장"}]
                    </span>
                    {entry.item}
                    {entry.note ? (
                      <span className="ml-1 text-slate-500">— {entry.note}</span>
                    ) : null}
                  </label>
                </li>
              );
            })}
          </ul>
        </div>

        {/* 수업 결·보강 계획 요약 (입력 시 출력·인쇄에 포함) */}
        {classCoverages.length > 0 && (
          <div className="mt-4 border-t border-slate-100 pt-3.5">
            <h3 className="text-xs font-semibold text-slate-700">
              연계된 수업 결·보강 계획 ({classCoverages.length}건 · HWPX/인쇄 자동 수록)
            </h3>
            <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] text-slate-600">
                  <tr>
                    <th className="px-2.5 py-1.5 font-semibold">일자/교시</th>
                    <th className="px-2.5 py-1.5 font-semibold">학급·과목</th>
                    <th className="px-2.5 py-1.5 font-semibold">조치</th>
                    <th className="px-2.5 py-1.5 font-semibold">세부 계획</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {classCoverages.map((c) => (
                    <tr key={c.id}>
                      <td className="px-2.5 py-1.5 tabular-nums">
                        {c.date} {c.period}
                      </td>
                      <td className="px-2.5 py-1.5">{c.classCode}</td>
                      <td className="px-2.5 py-1.5">
                        {COVERAGE_METHOD_LABELS[c.method]}
                      </td>
                      <td className="px-2.5 py-1.5 text-slate-600">{c.planNote}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 출력 버튼 (.hwpx / A4 인쇄 PDF / .ics) */}
        <div className="no-print mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={handleDownloadHwpx}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
          >
            <FileDown className="h-4 w-4" />
            <span>복무 검토 확인서 (.hwpx) 저장</span>
          </button>

          <button
            type="button"
            onClick={handlePrintPdf}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            <Printer className="h-4 w-4 text-teal-700" />
            <span>A4 인쇄/PDF</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadIcs}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            <CalendarPlus className="h-4 w-4 text-teal-700" />
            <span>일정 (.ics)</span>
          </button>
        </div>

        {exportStatus && (
          <p
            role="status"
            aria-live="polite"
            className="no-print mt-2 text-xs font-medium text-teal-800"
          >
            {exportStatus}
          </p>
        )}
      </section>

      {/* 최종 결재권자 확인 고지 */}
      <footer className="rounded-xl border border-slate-200 bg-slate-100/80 px-4 py-3 text-[11px] leading-relaxed text-slate-600">
        <strong className="font-semibold text-slate-800">최종 결재 확인 안내:</strong>{" "}
        교원 복무 규정은 시도교육청별 세부 지침 및 법령 개정에 따라 달라질 수 있습니다. 본
        시뮬레이터 결과와 원문 조항 인용은 사전 검토 참고용이며, 나이스(NEIS) 최종 상신 전
        반드시 소속 학교 결재권자(교감·교장) 및 복무담당자의 확인을 받으시기 바랍니다.
      </footer>
    </div>
  );
}
