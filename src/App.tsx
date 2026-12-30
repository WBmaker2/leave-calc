import { useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  BookOpenCheck,
  Calculator,
  Clock,
  GitCompareArrows,
  History,
  MessageCircleQuestion,
  ShieldCheck,
} from "lucide-react";
import { AnnualLeaveLedger } from "./components/AnnualLeaveLedger";
import { AuditHistoryDrawer } from "./components/AuditHistoryDrawer";
import { AuditSelfCheckCard } from "./components/AuditSelfCheckCard";
import { ClassCoveragePlanner } from "./components/ClassCoveragePlanner";
import {
  CommandPaletteDialog,
  type CommandPaletteAction,
} from "./components/CommandPaletteDialog";
import { ConcurrentRuleMatrix } from "./components/ConcurrentRuleMatrix";
import { LeaveSimulatorTabs } from "./components/LeaveSimulatorTabs";
import { ManualQaChatPane } from "./components/ManualQaChatPane";
import { ManualVaultBar } from "./components/ManualVaultBar";
import { ResultAndCitationPane } from "./components/ResultAndCitationPane";
import { SettingsDialog } from "./components/SettingsDialog";
import { TimeLeaveConverterCard } from "./components/TimeLeaveConverterCard";
import type { ConcurrentRuleEntry } from "./constants/concurrentRuleMatrix";
import { LEAVE_CATEGORY_META } from "./constants/leaveRuleTables";
import {
  QUICK_SCENARIO_PRESETS,
  useLeaveSimulator,
} from "./hooks/useLeaveSimulator";

type WorkspaceToolView =
  | "simulator"
  | "time_converter"
  | "concurrent_matrix"
  | "annual_ledger"
  | "manual_qa"
  | "audit_check"
  | "class_coverage"
  | "history";

export function App() {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [activeTool, setActiveTool] = useState<WorkspaceToolView>("simulator");

  const {
    input,
    setInput,
    setCategory,
    themeMode,
    toggleTheme,
    settings,
    updateSettings,
    apiKey,
    updateApiKey,
    vault,
    hasMultipleScopes,
    calcResult,
    classCoverages,
    setClassCoverages,
    historyEntries,
    handleSaveToHistory,
    handleLoadFromHistory,
    handleDeleteHistory,
    handleClearHistory,
    ledgerRecords,
    handleRecordToLedger,
    handleDeleteLedgerRecord,
    handleReplaceLedger,
    uploadProgress,
    uploadError,
    handleUploadManualPdf,
    handleClearManualVault,
    auditResult,
    isAuditStale,
    auditProgress,
    auditError,
    handleRunAiAudit,
    applyPreset,
    getAnonymousShareUrl,
  } = useLeaveSimulator();

  // Cmd/Ctrl + K 글로벌 단축키
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleAskManualFromMatrix = (entry: ConcurrentRuleEntry) => {
    setInput((prev) => ({
      ...prev,
      customQuestion: entry.manualQueryPrompt,
    }));
    setActiveTool("simulator");
  };

  const commandActions = useMemo<CommandPaletteAction[]>(() => {
    const catActions: CommandPaletteAction[] = LEAVE_CATEGORY_META.map((m) => ({
      id: `cat-${m.id}`,
      group: "복무 탭",
      title: m.label,
      keywords: `${m.shortLabel} ${m.summary} ${m.holidayRuleBadge}`,
      run: () => {
        setCategory(m.id);
        setActiveTool("simulator");
      },
    }));

    const presetActions: CommandPaletteAction[] = QUICK_SCENARIO_PRESETS.map((p) => ({
      id: `preset-${p.id}`,
      group: "대표 시나리오",
      title: p.label,
      keywords: p.description,
      run: () => {
        applyPreset(p);
        setActiveTool("simulator");
      },
    }));

    const toolActions: CommandPaletteAction[] = [
      {
        id: "tool-time",
        group: "실무 도구",
        title: "지각·조퇴·외출 시간 환산기 (8시간 = 1일)",
        keywords: "지각 조퇴 외출 시간 점심 공제 환산",
        run: () => setActiveTool("time_converter"),
      },
      {
        id: "tool-matrix",
        group: "실무 도구",
        title: "복무 병행 가능 여부 충돌 매트릭스",
        keywords: "육아시간 초과근무 출장 병행 충돌 감사",
        run: () => setActiveTool("concurrent_matrix"),
      },
      {
        id: "tool-ledger",
        group: "실무 도구",
        title: "연간 개인 복무 장부 & 백업/복원",
        keywords: "장부 누적 대시보드 월별 히트맵 백업 엑셀",
        run: () => setActiveTool("annual_ledger"),
      },
      {
        id: "tool-qa",
        group: "실무 도구",
        title: "복무요령 PDF 다중 턴 Q&A 상담",
        keywords: "챗봇 질문 상담 원문 PDF",
        run: () => setActiveTool("manual_qa"),
      },
      {
        id: "tool-audit",
        group: "실무 도구",
        title: "학기말 교무실 복무 감사 자가점검 (12항목)",
        keywords: "감사 자가점검 체크리스트 진단서",
        run: () => setActiveTool("audit_check"),
      },
      {
        id: "tool-cov",
        group: "실무 도구",
        title: "수업 결·보강 계획 메모 (HWPX 연동)",
        keywords: "수업 보강 교체 결강 HWPX",
        run: () => setActiveTool("class_coverage"),
      },
      {
        id: "tool-contract",
        group: "신분 전환",
        title: "기간제교사(계약제 교원) 복무 기준 모드 전환",
        keywords: "기간제 계약제 연차 유급병가",
        run: () => {
          setInput((prev) => ({ ...prev, employmentType: "contract" }));
          setActiveTool("simulator");
        },
      },
      {
        id: "tool-theme",
        group: "설정",
        title: themeMode === "dark" ? "라이트 모드로 전환" : "다크·고대비 모드로 전환",
        keywords: "다크모드 테마 화면 야간",
        run: toggleTheme,
      },
      {
        id: "tool-settings",
        group: "설정",
        title: "API 키 · 시도교육청 프로필 · 학사일정(.ics) 설정 열기",
        keywords: "API 키 시도교육청 개교기념일 재량휴업일 ics",
        run: () => setSettingsOpen(true),
      },
    ];

    return [...toolActions, ...catActions, ...presetActions];
  }, [applyPreset, setCategory, setInput, themeMode, toggleTheme]);

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900">
      <ManualVaultBar
        apiKey={apiKey}
        regionName={settings.regionName}
        themeMode={themeMode}
        vault={vault}
        hasMultipleScopes={hasMultipleScopes}
        uploadProgress={uploadProgress}
        uploadError={uploadError}
        onUploadPdf={handleUploadManualPdf}
        onClearVault={handleClearManualVault}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenCommandPalette={() => setPaletteOpen(true)}
        onToggleTheme={toggleTheme}
      />

      {/* 상단 실무 도구 네비게이션 바 */}
      <nav
        aria-label="실무 보조 도구 전환"
        className="no-print border-b border-slate-200 bg-white/90"
      >
        <div className="mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-4 py-2 sm:px-6">
          {[
            { id: "simulator" as const, label: "9대 복무 시뮬레이터", icon: Calculator },
            { id: "time_converter" as const, label: "시간 환산(8h=1일)", icon: Clock },
            { id: "concurrent_matrix" as const, label: "병행 매트릭스", icon: GitCompareArrows },
            {
              id: "annual_ledger" as const,
              label: `연간 복무 장부${
                ledgerRecords.length > 0 ? ` (${ledgerRecords.length})` : ""
              }`,
              icon: BarChart3,
            },
            { id: "manual_qa" as const, label: "복무요령 Q&A", icon: MessageCircleQuestion },
            { id: "audit_check" as const, label: "감사 자가점검", icon: ShieldCheck },
            {
              id: "class_coverage" as const,
              label: `결·보강 메모${
                classCoverages.length > 0 ? ` (${classCoverages.length})` : ""
              }`,
              icon: BookOpenCheck,
            },
            {
              id: "history" as const,
              label: `검토 이력${
                historyEntries.length > 0 ? ` (${historyEntries.length})` : ""
              }`,
              icon: History,
            },
          ].map((tool) => {
            const Icon = tool.icon;
            const active = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => setActiveTool(tool.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-teal-700 text-white"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tool.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          {/* 좌측: 선택된 실무 도구 워크스페이스 (인쇄 시 숨김) */}
          <div className="no-print lg:col-span-6">
            {activeTool === "simulator" && (
              <LeaveSimulatorTabs
                input={input}
                setInput={setInput}
                setCategory={setCategory}
                calcResult={calcResult}
                settings={settings}
                onApplyPreset={applyPreset}
              />
            )}

            {activeTool === "time_converter" && (
              <TimeLeaveConverterCard
                defaultDate={calcResult.startDate}
                onApplyToAnnualUsed={(decimalDays) => {
                  setInput((prev) => ({
                    ...prev,
                    category: "annual",
                    annual: {
                      ...prev.annual,
                      usedDaysThisYear: Number(
                        (prev.annual.usedDaysThisYear + decimalDays).toFixed(2)
                      ),
                    },
                  }));
                  setActiveTool("simulator");
                }}
                onApplyToSickUsed={(decimalDays) => {
                  setInput((prev) => ({
                    ...prev,
                    category: "sick_official",
                    sickOfficial: {
                      ...prev.sickOfficial,
                      subtype: "general_sick",
                      usedSickDaysThisYear: Number(
                        (prev.sickOfficial.usedSickDaysThisYear + decimalDays).toFixed(2)
                      ),
                    },
                  }));
                  setActiveTool("simulator");
                }}
              />
            )}

            {activeTool === "concurrent_matrix" && (
              <ConcurrentRuleMatrix onAskManualForRule={handleAskManualFromMatrix} />
            )}

            {activeTool === "annual_ledger" && (
              <AnnualLeaveLedger
                records={ledgerRecords}
                regionName={settings.regionName}
                annualEntitlementDays={calcResult.entitledAnnualDays ?? 21}
                sickCertThresholdDays={settings.sickCertificateThresholdDays}
                onDeleteRecord={handleDeleteLedgerRecord}
                onReplaceAll={handleReplaceLedger}
              />
            )}

            {activeTool === "manual_qa" && (
              <ManualQaChatPane
                apiKey={apiKey}
                vault={vault}
                onOpenSettings={() => setSettingsOpen(true)}
              />
            )}

            {activeTool === "audit_check" && <AuditSelfCheckCard />}

            {activeTool === "class_coverage" && (
              <ClassCoveragePlanner
                calcResult={calcResult}
                coverages={classCoverages}
                onChange={setClassCoverages}
              />
            )}

            {activeTool === "history" && (
              <AuditHistoryDrawer
                entries={historyEntries}
                regionName={settings.regionName}
                onLoadEntry={(entry) => {
                  handleLoadFromHistory(entry);
                  setActiveTool("simulator");
                }}
                onDeleteEntry={handleDeleteHistory}
                onClearAll={handleClearHistory}
              />
            )}
          </div>

          {/* 우측: 산정 결과 · 보수 가이드 · AI 원문 조항 인용 · 나이스 상신 문구 · HWPX/A4 PDF/ICS 출력 */}
          <div className="lg:col-span-6 print:col-span-12">
            <ResultAndCitationPane
              calcResult={calcResult}
              settings={settings}
              apiKey={apiKey}
              vault={vault}
              classCoverages={classCoverages}
              auditResult={auditResult}
              isAuditStale={isAuditStale}
              auditProgress={auditProgress}
              auditError={auditError}
              onRunAiAudit={handleRunAiAudit}
              onOpenSettings={() => setSettingsOpen(true)}
              onGetShareUrl={getAnonymousShareUrl}
              onSaveHistory={handleSaveToHistory}
              onRecordLedger={handleRecordToLedger}
            />
          </div>
        </div>
      </main>

      <SettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        apiKey={apiKey}
        onSaveApiKey={updateApiKey}
        settings={settings}
        onSaveSettings={updateSettings}
      />

      <CommandPaletteDialog
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        actions={commandActions}
      />
    </div>
  );
}

export default App;
