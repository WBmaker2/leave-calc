import { useEffect, useRef, useState } from "react";
import { Eye, EyeOff, KeyRound, Plus, SlidersHorizontal, Trash2, X } from "lucide-react";
import { DEFAULT_CUSTOM_RULE_SETTINGS } from "../constants/leaveRuleTables";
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
  const [draftKey, setDraftKey] = useState(apiKey);
  const [showKey, setShowKey] = useState(false);
  const [draftSettings, setDraftSettings] = useState<CustomRuleSettings>(settings);
  const [newHolidayDate, setNewHolidayDate] = useState("");
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDraftKey(apiKey);
  }, [apiKey, open]);

  useEffect(() => {
    setDraftSettings(settings);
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
    setDraftSettings((prev) => ({
      ...prev,
      extraHolidays: prev.extraHolidays.filter((d) => d !== dateStr),
    }));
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
          <div className="space-y-1.5">
            <label htmlFor="gemini-api-key" className="block text-xs font-medium text-slate-700">
              Gemini API Key (gemini-3.5-flash-lite 전용)
            </label>
            <div className="flex gap-2">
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
                className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3 text-slate-600 hover:bg-slate-50"
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <p className="text-xs leading-relaxed text-slate-500">
              API 키는 현재 브라우저 로컬 저장소에만 보관되며 외부 서버로 전송되지 않습니다.
              API 키가 없어도 Layer 1 로컬 법정 일수 계산기와 .hwpx/.ics 출력은 100% 오프라인으로 동작합니다.
            </p>
          </div>
        </fieldset>

        {/* 시도교육청 기준 커스텀 */}
        <fieldset className="space-y-3 rounded-xl border border-slate-200 p-4">
          <legend className="px-1 text-xs font-semibold text-slate-700">
            시도교육청 세부 복무 기준 커스텀
          </legend>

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

          {/* 학교 지정 휴업일 추가 */}
          <div className="border-t border-slate-100 pt-3">
            <label htmlFor="extra-holiday-date" className="mb-1 block text-xs font-medium text-slate-700">
              학교 개교기념일 · 재량휴업일 추가 (선택)
            </label>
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
              <div className="mt-2 flex flex-wrap gap-1.5">
                {draftSettings.extraHolidays.map((d) => (
                  <span
                    key={d}
                    className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs text-slate-700 tabular-nums"
                  >
                    {d}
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
