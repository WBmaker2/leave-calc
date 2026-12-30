import { useState } from "react";
import { LeaveSimulatorTabs } from "./components/LeaveSimulatorTabs";
import { ManualVaultBar } from "./components/ManualVaultBar";
import { ResultAndCitationPane } from "./components/ResultAndCitationPane";
import { SettingsDialog } from "./components/SettingsDialog";
import { useLeaveSimulator } from "./hooks/useLeaveSimulator";

export function App() {
  const [settingsOpen, setSettingsOpen] = useState(false);

  const {
    input,
    setInput,
    setCategory,
    settings,
    updateSettings,
    apiKey,
    updateApiKey,
    vault,
    calcResult,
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
  } = useLeaveSimulator();

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900">
      <ManualVaultBar
        apiKey={apiKey}
        regionName={settings.regionName}
        vault={vault}
        uploadProgress={uploadProgress}
        uploadError={uploadError}
        onUploadPdf={handleUploadManualPdf}
        onClearVault={handleClearManualVault}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          {/* 좌측: 5대 복무 시뮬레이터 입력 폼 & 미니 달력 */}
          <div className="lg:col-span-6">
            <LeaveSimulatorTabs
              input={input}
              setInput={setInput}
              setCategory={setCategory}
              calcResult={calcResult}
              settings={settings}
              onApplyPreset={applyPreset}
            />
          </div>

          {/* 우측: 산정 결과 · AI 원문 조항 인용 · 나이스 상신 문구 · HWPX/ICS 출력 */}
          <div className="lg:col-span-6">
            <ResultAndCitationPane
              calcResult={calcResult}
              settings={settings}
              apiKey={apiKey}
              vault={vault}
              auditResult={auditResult}
              isAuditStale={isAuditStale}
              auditProgress={auditProgress}
              auditError={auditError}
              onRunAiAudit={handleRunAiAudit}
              onOpenSettings={() => setSettingsOpen(true)}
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
