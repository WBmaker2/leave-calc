import { useState } from "react";
import {
  BookOpenCheck,
  Calculator,
  Clock,
  GitCompareArrows,
  History,
} from "lucide-react";
import { AuditHistoryDrawer } from "./components/AuditHistoryDrawer";
import { ClassCoveragePlanner } from "./components/ClassCoveragePlanner";
import { ConcurrentRuleMatrix } from "./components/ConcurrentRuleMatrix";
import { LeaveSimulatorTabs } from "./components/LeaveSimulatorTabs";
import { ManualVaultBar } from "./components/ManualVaultBar";
import { ResultAndCitationPane } from "./components/ResultAndCitationPane";
import { SettingsDialog } from "./components/SettingsDialog";
import { TimeLeaveConverterCard } from "./components/TimeLeaveConverterCard";
import type { ConcurrentRuleEntry } from "./constants/concurrentRuleMatrix";
import { useLeaveSimulator } from "./hooks/useLeaveSimulator";

type WorkspaceToolView =
  | "simulator"
  | "time_converter"
  | "concurrent_matrix"
  | "class_coverage"
  | "history";

export function App() {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activeTool, setActiveTool] = useState<WorkspaceToolView>("simulator");

  const {
    input,
    setInput,
    setCategory,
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

  const handleAskManualFromMatrix = (entry: ConcurrentRuleEntry) => {
    setInput((prev) => ({
      ...prev,
      customQuestion: entry.manualQueryPrompt,
    }));
    setActiveTool("simulator");
  };

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900">
      <ManualVaultBar
        apiKey={apiKey}
        regionName={settings.regionName}
        vault={vault}
        hasMultipleScopes={hasMultipleScopes}
        uploadProgress={uploadProgress}
        uploadError={uploadError}
        onUploadPdf={handleUploadManualPdf}
        onClearVault={handleClearManualVault}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {/* 상단 실무 도구 네비게이션 바 */}
      <nav
        aria-label="실무 보조 도구 전환"
        className="no-print border-b border-slate-200 bg-white/90"
      >
        <div className="mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-4 py-2 sm:px-6">
          {[
            { id: "simulator" as const, label: "8대 복무 시뮬레이터", icon: Calculator },
            {
              id: "time_converter" as const,
              label: "지각·조퇴 시간 환산(8h=1일)",
              icon: Clock,
            },
            {
              id: "concurrent_matrix" as const,
              label: "복무 병행 충돌 매트릭스",
              icon: GitCompareArrows,
            },
            {
              id: "class_coverage" as const,
              label: `수업 결·보강 메모${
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
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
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
              <TimeLeaveConverterCard defaultDate={calcResult.startDate} />
            )}

            {activeTool === "concurrent_matrix" && (
              <ConcurrentRuleMatrix onAskManualForRule={handleAskManualFromMatrix} />
            )}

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
                onLoadEntry={(entry) => {
                  handleLoadFromHistory(entry);
                  setActiveTool("simulator");
                }}
                onDeleteEntry={handleDeleteHistory}
                onClearAll={handleClearHistory}
              />
            )}
          </div>

          {/* 우측: 산정 결과 · AI 원문 조항 인용 · 나이스 상신 문구 · HWPX/A4 PDF/ICS 출력 */}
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
    </div>
  );
}

export default App;
