import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  Database,
  Download,
  KeyRound,
  Loader2,
  Moon,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Trash2,
  Upload,
} from "lucide-react";
import type { UploadManualProgress } from "../services/gemini/manualStoreService";
import type { ThemeMode } from "../services/storage/leaveDb";
import type { ManualDocumentScope, ManualVaultRecord } from "../types/leaveCalc";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface ManualVaultBarProps {
  apiKey: string;
  regionName: string;
  themeMode: ThemeMode;
  vault: ManualVaultRecord | null;
  hasMultipleScopes: boolean;
  uploadProgress: UploadManualProgress | null;
  uploadError: string | null;
  onUploadPdf: (file: File, scope: ManualDocumentScope) => void;
  onClearVault: () => void;
  onOpenSettings: () => void;
  onOpenCommandPalette: () => void;
  onToggleTheme: () => void;
}

const MAX_FREE_STORE_BYTES = 1024 * 1024 * 1024; // 1GB 무료 저장소

const SCOPE_LABELS: Record<ManualDocumentScope, string> = {
  moe: "교육부 표준",
  regional: "시도교육청 지침",
  school: "학교 내부 규정",
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ManualVaultBar({
  apiKey,
  regionName,
  themeMode,
  vault,
  hasMultipleScopes,
  uploadProgress,
  uploadError,
  onUploadPdf,
  onClearVault,
  onOpenSettings,
  onOpenCommandPalette,
  onToggleTheme,
}: ManualVaultBarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedScope, setSelectedScope] = useState<ManualDocumentScope>("moe");
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(
    null
  );

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => window.removeEventListener("beforeinstallprompt", onBeforeInstall);
  }, []);

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    setInstallPrompt(null);
  };

  const totalBytes =
    vault?.files.reduce((acc, f) => acc + (f.sizeBytes || 0), 0) ?? 0;
  const usagePercent = Math.min(100, (totalBytes / MAX_FREE_STORE_BYTES) * 100);
  const isUploading = uploadProgress !== null && uploadProgress.phase !== "done";

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadPdf(file, selectedScope);
    }
    e.target.value = "";
  };

  return (
    <header className="no-print border-b border-slate-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-3.5 sm:px-6">
        {/* 상단 브랜드 & 주요 컨트롤 */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-slate-900">
                  LeaveCalc
                </h1>
                <span className="rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-800">
                  교원 복무 워크벤치 v4
                </span>
              </div>
              <p className="text-xs text-slate-500">
                {regionName} · 9대 복무·기간제·연간장부 + 다중 PDF 근거 Q&amp;A
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenCommandPalette}
              title="빠른 복무 검색 명령 팔레트 (Cmd/Ctrl + K)"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <Search className="h-3.5 w-3.5 text-teal-700" />
              <span className="hidden sm:inline">빠른 검색</span>
              <kbd className="rounded border border-slate-300 bg-white px-1 py-0.5 font-mono text-[10px] text-slate-500">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={themeMode === "dark" ? "라이트 모드로 전환" : "다크 모드로 전환"}
              title={themeMode === "dark" ? "라이트 모드" : "다크·고대비 모드"}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            >
              {themeMode === "dark" ? (
                <Sun className="h-4 w-4 text-amber-500" />
              ) : (
                <Moon className="h-4 w-4 text-slate-600" />
              )}
            </button>
            {installPrompt && (
              <button
                type="button"
                onClick={handleInstallPwa}
                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 bg-teal-50 px-2.5 py-1.5 text-xs font-medium text-teal-900 hover:bg-teal-100"
              >
                <Download className="h-3.5 w-3.5" />
                <span>오프라인 앱 설치</span>
              </button>
            )}

            <span
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800"
              title="실명·학교명·진단명은 전송하지 않고 익명 날짜·일수 조건만 처리합니다."
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Zero-PII 익명 처리
            </span>

            <button
              type="button"
              onClick={onOpenSettings}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                apiKey
                  ? "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  : "border-teal-600 bg-teal-50 text-teal-800 hover:bg-teal-100"
              }`}
            >
              {apiKey ? (
                <>
                  <SlidersHorizontal className="h-3.5 w-3.5 text-teal-700" />
                  <span>API 키 연결됨 · 기준 설정</span>
                </>
              ) : (
                <>
                  <KeyRound className="h-3.5 w-3.5 text-teal-700" />
                  <span>API 키 · 기준 설정</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* 복무요령 PDF 영구 서고 상태 바 (다중 스코프 지원) */}
        <div className="mt-3 flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
              <Database className="h-3.5 w-3.5 text-teal-700" />
              <span>복무요령 PDF 서고</span>
            </div>

            {vault && vault.files.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-800">
                  <CheckCircle2 className="h-3 w-3" />
                  영구 색인 {vault.files.length}건
                </span>
                {hasMultipleScopes && (
                  <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-800">
                    교육부 vs 시도·학교 비교 활성
                  </span>
                )}
                {vault.files.slice(-2).map((f) => (
                  <span
                    key={f.id}
                    className="max-w-[180px] truncate rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-600"
                    title={`[${SCOPE_LABELS[f.scope ?? "moe"]}] ${f.fileName}`}
                  >
                    [{SCOPE_LABELS[f.scope ?? "moe"]}] {f.fileName}
                  </span>
                ))}
              </div>
            ) : (
              <span className="text-xs text-slate-500">
                미색인 — 교육부 표준·시도교육청 지침 PDF를 함께 색인하면 원문 출처와 특례 차이를 자동 비교합니다 (1GB 무료)
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* 1GB 용량 게이지 */}
            <div className="flex items-center gap-2">
              <div
                className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-200"
                role="progressbar"
                aria-label="복무요령 PDF 서고 무료 용량 사용률"
                aria-valuenow={Math.round(usagePercent)}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="h-full rounded-full bg-teal-600 transition-all"
                  style={{ width: `${Math.max(usagePercent, totalBytes > 0 ? 3 : 0)}%` }}
                />
              </div>
              <span className="text-[11px] text-slate-500 tabular-nums">
                {formatBytes(totalBytes)} / 1 GB
              </span>
            </div>

            <select
              aria-label="업로드할 복무요령 문서 구분"
              value={selectedScope}
              onChange={(e) => setSelectedScope(e.target.value as ManualDocumentScope)}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-700"
            >
              <option value="moe">교육부 표준</option>
              <option value="regional">시도교육청 지침</option>
              <option value="school">학교 내부 규정</option>
            </select>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              onChange={handleFileChange}
              className="sr-only"
              aria-label="교원 복무업무 처리요령 PDF 선택"
            />

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={isUploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isUploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-700" />
                ) : (
                  <Upload className="h-3.5 w-3.5 text-teal-700" />
                )}
                <span>{vault ? "PDF 추가 색인" : "복무요령 PDF 업로드"}</span>
              </button>

              {vault && (
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={onClearVault}
                  title="색인된 복무요령 서고 초기화"
                  aria-label="복무요령 서고 초기화"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* 업로드 진행 상태 / 에러 메시지 */}
        {uploadProgress && (
          <div
            role="status"
            aria-live="polite"
            className="mt-2 flex items-center gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs text-teal-900"
          >
            {uploadProgress.phase !== "done" ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-teal-700" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-teal-700" />
            )}
            <span>{uploadProgress.message}</span>
          </div>
        )}

        {uploadError && (
          <div
            role="alert"
            className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
          >
            {uploadError}
          </div>
        )}
      </div>
    </header>
  );
}
