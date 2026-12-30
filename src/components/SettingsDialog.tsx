import { useEffect, useRef, useState } from "react";
import {
  CalendarPlus,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Plus,
  SlidersHorizontal,
  Trash2,
  Wifi,
  X,
} from "lucide-react";
import {
  DEFAULT_CUSTOM_RULE_SETTINGS,
  REGIONAL_RULE_PRESETS,
} from "../constants/leaveRuleTables";
import { parseSchoolHolidaysFromIcs } from "../services/calendar/icsHolidayImporter";
import { testGeminiApiKey } from "../services/gemini/geminiClient";
import type { CustomRuleSettings } from "../types/leaveCalc";

interface SettingsDialogProps {
  open: boolean;
  onClose: () => void;
  apiKey: string;
  onSaveApiKey: (key: string) => void;
  settings: CustomRuleSettings;
  onSaveSettings: (next: CustomRuleSettings) => Promise<void>;
}

export function SettingsDialog({
  open,
  onClose,
  apiKey,
  onSaveApiKey,
  settings,
  onSaveSettings,
}: SettingsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const icsInputRef = useRef<HTMLInputElement>(null);

  const [draftKey, setDraftKey] = useState(apiKey);
  const [showKey, setShowKey] = useState(false);
  const [testingKey, setTestingKey] = useState(false);
  const [keyTestResult, setKeyTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const [draftSettings, setDraftSettings] = useState<CustomRuleSettings>(settings);
  const [newHolidayDate, setNewHolidayDate] = useState("");
  const [icsImportNotice, setIcsImportNotice] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDraftKey(apiKey);
    setKeyTestResult(null);
  }, [apiKey, open]);

  useEffect(() => {
    setDraftSettings(settings);
    setIcsImportNotice(null);
  }, [settings, open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Safari 등 closedby 미지원 브라우저용 light-dismiss 폴백
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      onClose();
    };

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    let pressedOutside = false;
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
    };

    dialog.addEventListener("close", handleClose);
    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("pointerup", onPointerUp);
    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("pointerup", onPointerUp);
    };
  }, [onClose]);

  const handleTestKey = async () => {
    setKeyTestResult(null);
    if (!draftKey.trim()) {
      setKeyTestResult({ ok: false, message: "먼저 API 키를 입력해 주세요." });
      return;
    }
    setTestingKey(true);
    const res = await testGeminiApiKey(draftKey);
    setTestingKey(false);
    setKeyTestResult(res);
  };

  const handleAddHoliday = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(newHolidayDate)) return;
    if (draftSettings.extraHolidays.includes(newHolidayDate)) return;
    setDraftSettings((prev) => ({
      ...prev,
      extraHolidays: [...prev.extraHolidays, newHolidayDate].sort(),
    }));
    setNewHolidayDate("");
  };

  const handleRemoveHoliday = (dateStr: string) => {
    setDraftSettings((prev) => {
      const nextLabels = { ...(prev.extraHolidayLabels ?? {}) };
      delete nextLabels[dateStr];
      return {
        ...prev,
        extraHolidays: prev.extraHolidays.filter((d) => d !== dateStr),
        extraHolidayLabels: nextLabels,
      };
    });
  };

  const handleImportIcs = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const text = await file.text();
    let imported = parseSchoolHolidaysFromIcs(text, true);
    if (imported.length === 0) {
      imported = parseSchoolHolidaysFromIcs(text, false);
    }
    if (imported.length === 0) {
      setIcsImportNotice("학사일정 파일에서 휴업일 일정을 찾지 못했습니다.");
      return;
    }

    setDraftSettings((prev) => {
      const mergedDates = new Set(prev.extraHolidays);
      const nextLabels = { ...(prev.extraHolidayLabels ?? {}) };
      for (const item of imported) {
        mergedDates.add(item.date);
        nextLabels[item.date] = item.summary;
      }
      return {
        ...prev,
        extraHolidays: Array.from(mergedDates).sort(),
        extraHolidayLabels: nextLabels,
      };
    });
    setIcsImportNotice(`학사일정에서 휴업일 ${imported.length}건을 불러왔습니다.`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    onSaveApiKey(draftKey);
    await onSaveSettings(draftSettings);
    setSavedNotice(true);
    setTimeout(() => {
      setSavedNotice(false);
      dialogRef.current?.close();
    }, 550);
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="settings-dialog-title"
      {...({ closedby: "any" } as Record<string, string>)}
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-teal-700" />
          <h1 id="settings-dialog-title" className="text-base font-semibold text-slate-900">
            API 키 및 시도교육청 복무 기준 설정
          </h1>
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="설정 창 닫기"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5 overflow-y-auto px-5 py-4">
        {/* Gemini API Key (BYOK) */}
        <fieldset className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <legend className="flex items-center gap-1.5 px-1 text-xs font-semibold text-slate-700">
            <KeyRound className="h-3.5 w-3.5 text-teal-700" />
            Google AI Studio 무료 API 키 (BYOK)
          </legend>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="gemini-api-key" className="block text-xs font-medium text-slate-700">
                Gemini API Key (gemini-3.5-flash-lite 전용)
              </label>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-800 hover:underline"
              >
                <span>무료 키 발급(AI Studio)</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <div className="flex gap-1.5">
              <input
                id="gemini-api-key"
                name="geminiApiKey"
                type={showKey ? "text" : "password"}
                value={draftKey}
                onChange={(e) => setDraftKey(e.target.value)}
                placeholder="AIzaSy..."
                autoComplete="off"
                spellCheck={false}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                aria-pressed={showKey}
                aria-label={showKey ? "API 키 숨기기" : "API 키 표시하기"}
                className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-2.5 text-slate-600 hover:bg-slate-50"
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
              <button
                type="button"
                disabled={testingKey}
                onClick={handleTestKey}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-teal-600 bg-teal-50 px-2.5 text-xs font-semibold text-teal-900 hover:bg-teal-100 disabled:opacity-60"
              >
                {testingKey ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Wifi className="h-3.5 w-3.5" />
                )}
                <span>연결 테스트</span>
              </button>
            </div>

            {keyTestResult && (
              <div
                role="status"
                className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs ${
                  keyTestResult.ok
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-rose-200 bg-rose-50 text-rose-800"
                }`}
              >
                {keyTestResult.ok && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
                <span>{keyTestResult.message}</span>
              </div>
            )}

            <p className="text-xs leading-relaxed text-slate-500">
              API 키는 현재 브라우저 로컬 저장소에만 보관되며 외부 서버로 전송되지 않습니다.
              API 키가 없어도 Layer 1 로컬 법정 일수 계산기와 .hwpx/.ics 출력은 100% 오프라인으로 동작합니다.
            </p>
          </div>
        </fieldset>

        {/* 시도교육청 기준 프로필 프리셋 & 커스텀 */}
        <fieldset className="space-y-3 rounded-xl border border-slate-200 p-4">
          <legend className="px-1 text-xs font-semibold text-slate-700">
            시도교육청 세부 복무 기준 프로필
          </legend>

          <div>
            <label htmlFor="regional-preset" className="mb-1 block text-xs font-medium text-slate-700">
              교육청 프리셋 빠른 선택
            </label>
            <select
              id="regional-preset"
              value=""
              onChange={(e) => {
                const preset = REGIONAL_RULE_PRESETS.find((p) => p.id === e.target.value);
                if (!preset) return;
                setDraftSettings((prev) => ({
                  ...prev,
                  ...preset.settings,
                }));
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700"
            >
              <option value="">-- 교육부 표준 / 시도교육청 프로필 선택 --</option>
              {REGIONAL_RULE_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label} ({p.note})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="region-name" className="mb-1 block text-xs font-medium text-slate-700">
                적용 기준 프로필명
              </label>
              <input
                id="region-name"
                type="text"
                value={draftSettings.regionName}
                onChange={(e) =>
                  setDraftSettings((prev) => ({ ...prev, regionName: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="spouse-birth-days" className="mb-1 block text-xs font-medium text-slate-700">
                배우자 출산 휴가 일수 (일)
              </label>
              <input
                id="spouse-birth-days"
                type="number"
                min={5}
                max={30}
                value={draftSettings.spouseBirthDays}
                onChange={(e) =>
                  setDraftSettings((prev) => ({
                    ...prev,
                    spouseBirthDays: Number(e.target.value) || 20,
                  }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                표준 20일 (다태아 25일 / 구 기준 10일)
              </p>
            </div>

            <div>
              <label htmlFor="sick-cert-threshold" className="mb-1 block text-xs font-medium text-slate-700">
                병가 진단서 필수 초과 기준 (일)
              </label>
              <input
                id="sick-cert-threshold"
                type="number"
                min={1}
                max={30}
                value={draftSettings.sickCertificateThresholdDays}
                onChange={(e) =>
                  setDraftSettings((prev) => ({
                    ...prev,
                    sickCertificateThresholdDays: Number(e.target.value) || 6,
                  }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                연 누계 6일 초과(7일째부터) 필수
              </p>
            </div>
          </div>

          {/* 학교 지정 휴업일 수동 추가 + .ics 학사일정 일괄 가져오기 */}
          <div className="space-y-2 border-t border-slate-100 pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="extra-holiday-date" className="text-xs font-medium text-slate-700">
                학교 개교기념일 · 재량휴업일 관리
              </label>
              <div>
                <input
                  ref={icsInputRef}
                  type="file"
                  accept=".ics,text/calendar"
                  onChange={handleImportIcs}
                  className="sr-only"
                />
                <button
                  type="button"
                  onClick={() => icsInputRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded-md border border-teal-300 bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-900 hover:bg-teal-100"
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  <span>학사일정 (.ics) 일괄 가져오기</span>
                </button>
              </div>
            </div>

            {icsImportNotice && (
              <p role="status" className="text-xs font-medium text-teal-800">
                {icsImportNotice}
              </p>
            )}

            <div className="flex gap-2">
              <input
                id="extra-holiday-date"
                type="date"
                value={newHolidayDate}
                onChange={(e) => setNewHolidayDate(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm tabular-nums"
              />
              <button
                type="button"
                onClick={handleAddHoliday}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" />
                추가
              </button>
            </div>
            {draftSettings.extraHolidays.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {draftSettings.extraHolidays.map((d) => (
                  <span
                    key={d}
                    className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs text-slate-700 tabular-nums"
                  >
                    {d}
                    {draftSettings.extraHolidayLabels?.[d]
                      ? ` (${draftSettings.extraHolidayLabels[d]})`
                      : ""}
                    <button
                      type="button"
                      onClick={() => handleRemoveHoliday(d)}
                      aria-label={`${d} 휴업일 삭제`}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </fieldset>

        <div className="flex items-center justify-between border-t border-slate-200 pt-3">
          <button
            type="button"
            onClick={() => setDraftSettings({ ...DEFAULT_CUSTOM_RULE_SETTINGS })}
            className="text-xs font-medium text-slate-500 underline-offset-2 hover:text-slate-800 hover:underline"
          >
            교육부 표준값으로 복원
          </button>

          <div className="flex items-center gap-2">
            {savedNotice && (
              <span role="status" className="text-xs font-medium text-teal-700">
                저장되었습니다
              </span>
            )}
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              취소
            </button>
            <button
              type="submit"
              className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
            >
              설정 저장
            </button>
          </div>
        </div>
      </form>
    </dialog>
  );
}
