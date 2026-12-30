import { useState } from "react";
import {
  AlertTriangle,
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
  Scale,
  ShieldAlert,
  Terminal,
} from "lucide-react";
import { formatKoreanDate } from "../services/calc/leaveRuleCalculator";
import { downloadLeaveConfirmHwpx } from "../services/export/leaveConfirmHwpxBuilder";
import { downloadLeaveIcs } from "../services/export/leaveIcsExporter";
import type { AuditPipelineProgress } from "../services/gemini/leaveAuditPipeline";
import type {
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
  auditResult: CombinedAiAuditResult | null;
  isAuditStale: boolean;
  auditProgress: AuditPipelineProgress | null;
  auditError: string | null;
  onRunAiAudit: () => void;
  onOpenSettings: () => void;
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

export function ResultAndCitationPane({
  calcResult,
  settings,
  apiKey,
  vault,
  auditResult,
  isAuditStale,
  auditProgress,
  auditError,
  onRunAiAudit,
  onOpenSettings,
}: ResultAndCitationPaneProps) {
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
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

  const handleCopy = async (text: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1800);
    } catch {
      // fallback
      const textarea = document.createElement("textarea");
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1800);
    }
  };

  const handleDownloadHwpx = async () => {
    try {
      const fileName = await downloadLeaveConfirmHwpx({
        calcResult,
        settings,
        aiAudit: isAuditStale ? null : auditResult,
        generatedAtIso: new Date().toISOString(),
      });
      setExportStatus(`복무 검토 확인서(${fileName})를 저장했습니다.`);
      setTimeout(() => setExportStatus(null), 3000);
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

  return (
    <div className="space-y-4">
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
          <span className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-800">
            <CheckCircle2 className="h-3.5 w-3.5" />
            로컬 즉시 계산 완료
          </span>
        </div>

        {/* 핵심 지표 3칸 */}
        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {calcResult.metrics.map((metric) => {
            const boxStyle =
              metric.emphasis === "danger"
                ? "border-rose-200 bg-rose-50/70"
                : metric.emphasis === "primary"
                ? "border-teal-200 bg-teal-50/60"
                : "border-slate-200 bg-slate-50/70";
            const valueStyle =
              metric.emphasis === "danger"
                ? "text-rose-800"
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

        {/* 산정 공식 상세 */}
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-3">
          <h3 className="text-xs font-semibold text-slate-700">산정 근거 및 계산 내역</h3>
          <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-slate-600">
            {calcResult.formulaBreakdown.map((line, i) => (
              <li key={i} className="flex items-start gap-1.5 tabular-nums">
                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-teal-600" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>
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
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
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

        {/* 진행 상태 */}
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

        {/* 오류 안내 */}
        {auditError && (
          <div
            role="alert"
            className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800"
          >
            {auditError}
          </div>
        )}

        {/* 입력 변경으로 인한 구버전 알림 */}
        {isAuditStale && (
          <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            입력 조건이 변경되었습니다. 최신 조건에 맞는 원문 근거와 검산 결과를 보려면 위 버튼을 다시 실행해 주세요.
          </div>
        )}

        {/* AI 결과 미실행 상태 안내 */}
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
                : "복무요령 원문 조항 인용과 병행 예외 판정이 필요하면 상단 서고에 교육부·시도교육청 복무요령 PDF를 1회 업로드한 뒤 실행해 주세요."}
            </p>
          </div>
        )}

        {/* Stage 1 & Stage 2 결과 렌더링 */}
        {auditResult && (
          <div className={`mt-4 space-y-3 ${isAuditStale ? "opacity-65" : ""}`}>
            {/* Stage 1 요약 & 병행 판정 */}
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
                    {auditResult.stage1.foundInManual ? "PDF 근거 확인됨" : "PDF 내 직접 근거 미확인"}
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                      CONCURRENT_BADGE_META[auditResult.stage1.concurrentRuleStatus]
                        ?.className ?? "border-slate-200 bg-white text-slate-700"
                    }`}
                  >
                    {CONCURRENT_BADGE_META[auditResult.stage1.concurrentRuleStatus]?.label ??
                      auditResult.stage1.concurrentRuleStatus}
                  </span>
                </div>
              </div>

              <p className="mt-2 text-xs leading-relaxed text-slate-700">
                {auditResult.stage1.manualSummary}
              </p>
              {auditResult.stage1.concurrentRuleReason && (
                <p className="mt-1.5 text-xs text-slate-600">
                  <span className="font-semibold text-slate-800">병행 검토: </span>
                  {auditResult.stage1.concurrentRuleReason}
                </p>
              )}

              {/* 발췌 조항 목록 */}
              {auditResult.stage1.excerpts.length > 0 && (
                <div className="mt-3 space-y-2">
                  {auditResult.stage1.excerpts.map((ex, idx) => (
                    <blockquote
                      key={idx}
                      className="rounded-lg border border-slate-200 bg-white p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1 font-semibold text-teal-800">
                        <span>{ex.heading}</span>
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

              {/* file_citation 출처 배지 */}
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

            {/* Stage 2: Python code_execution 교차 검산 */}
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

      {/* 나이스(NEIS) 상신 사유 1클릭 복사 + 필수 증빙 체크리스트 */}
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
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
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

        {/* 출력 버튼 (.hwpx / .ics) */}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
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
            onClick={handleDownloadIcs}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            <CalendarPlus className="h-4 w-4 text-teal-700" />
            <span>일정 (.ics)</span>
          </button>
        </div>

        {exportStatus && (
          <p
            role="status"
            aria-live="polite"
            className="mt-2 text-xs font-medium text-teal-800"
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
