import { useCallback, useEffect, useMemo, useState } from "react";
import { DEFAULT_CUSTOM_RULE_SETTINGS } from "../constants/leaveRuleTables";
import { runLeaveSimulation } from "../services/calc/leaveRuleCalculator";
import { formatGeminiError } from "../services/gemini/geminiClient";
import {
  runLeaveAuditPipeline,
  type AuditPipelineProgress,
} from "../services/gemini/leaveAuditPipeline";
import {
  deleteManualStore,
  uploadManualPdfToStore,
  type UploadManualProgress,
} from "../services/gemini/manualStoreService";
import {
  buildAnonymousShareUrl,
  decodeAnonymousShareHash,
} from "../services/share/anonymousShareLink";
import {
  clearAuditHistory,
  deleteAuditHistoryEntry,
  loadAuditHistory,
  loadCustomRuleSettings,
  loadManualVault,
  loadSavedApiKey,
  saveApiKey,
  saveAuditHistoryEntry,
  saveCustomRuleSettings,
  saveManualVault,
} from "../services/storage/leaveDb";
import type {
  AuditHistoryEntry,
  ClassCoverageEntry,
  CombinedAiAuditResult,
  CustomRuleSettings,
  LeaveCategory,
  LeaveSimulationInput,
  ManualDocumentScope,
  ManualVaultRecord,
} from "../types/leaveCalc";

function getDefaultTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function createInitialSimulationInput(): LeaveSimulationInput {
  const today = getDefaultTodayIso();
  return {
    category: "annual",
    annual: {
      serviceBracketId: "over_6y",
      leaveOfAbsenceMonths: 0,
      exemptAbsenceApplied: false,
      isSchoolVacation: false,
      usedDaysThisYear: 3,
      startDate: today,
      requestedDays: 3,
    },
    familyEvent: {
      eventCode: "grandparents_death",
      startDate: today,
      remoteExtraDays: 0,
      spouseBirthSplitMode: false,
      spouseBirthDeliveryDate: today,
      spouseBirthSplits: [
        { id: "split-1", startDate: today, days: 10 },
        { id: "split-2", startDate: "2026-06-01", days: 10 },
      ],
    },
    maternity: {
      maternityType: "single",
      startDate: today,
      expectedDeliveryDate: "2027-02-10",
    },
    childcareTime: {
      subtype: "childcare",
      startDate: today,
      requestedDays: 5,
      dailyHours: 2,
      usagePattern: "early_leave",
      childBirthYearMonth: "2021-05",
      usedChildcareMonths: 6,
      pregnancyWeeks: 20,
      concurrentCheck: "overtime",
    },
    sickOfficial: {
      subtype: "general_sick",
      startDate: today,
      requestedDays: 3,
      usedSickDaysThisYear: 4,
      officialLeaveReason: "국가건강검진 수검",
    },
    familyCare: {
      startDate: today,
      requestedDays: 2,
      usedPaidDaysThisYear: 0,
      usedTotalDaysThisYear: 0,
      childrenCount: 2,
      isSingleParentOrDisabledChild: false,
      careReason: "child_school_event",
    },
    specialMaternal: {
      subtype: "prenatal_checkup",
      startDate: today,
      requestedDays: 1,
      usedPrenatalCheckupDays: 2,
      infertilityMethod: "ivf_fresh",
      miscarriageWeeks: 14,
    },
    article41: {
      startDate: "2026-07-27",
      requestedDays: 5,
      isVacationPeriod: true,
      trainingType: "self_research",
      isOverseas: false,
    },
    customQuestion: "",
  };
}

export interface QuickScenarioPreset {
  id: string;
  label: string;
  description: string;
  apply: (prev: LeaveSimulationInput) => LeaveSimulationInput;
}

export const QUICK_SCENARIO_PRESETS: QuickScenarioPreset[] = [
  {
    id: "pro_rata_return",
    label: "휴직 5개월 복직 비례 연가",
    description: "6년 이상 · 휴직 5개월 복직 시 월할 연가",
    apply: (prev) => ({
      ...prev,
      category: "annual",
      annual: {
        ...prev.annual,
        serviceBracketId: "over_6y",
        leaveOfAbsenceMonths: 5,
        exemptAbsenceApplied: false,
        isSchoolVacation: false,
        usedDaysThisYear: 0,
        startDate: "2026-09-01",
        requestedDays: 3,
      },
      customQuestion:
        "육아휴직 5개월 후 복직했을 때 연가 비례 산정 예외 규정이 있나요?",
    }),
  },
  {
    id: "friday_family_event",
    label: "금요일 경조사(대체공휴일 포함)",
    description: "토·일·대체공휴일 건너뛰기 5일 + 2개월 연속 달력 확인",
    apply: (prev) => ({
      ...prev,
      category: "family_event",
      familyEvent: {
        ...prev.familyEvent,
        eventCode: "spouse_or_parents_death",
        startDate: "2026-02-27",
        remoteExtraDays: 0,
        spouseBirthSplitMode: false,
      },
      customQuestion:
        "금요일 사유 발생 시 토·일 및 삼일절 대체공휴일이 경조사 일수에서 제외되나요?",
    }),
  },
  {
    id: "spouse_birth_split",
    label: "배우자 출산 20일 2회 분할",
    description: "출산일로부터 120일 이내 10일+10일 분할 검증",
    apply: (prev) => ({
      ...prev,
      category: "family_event",
      familyEvent: {
        ...prev.familyEvent,
        eventCode: "spouse_birth",
        startDate: "2026-04-06",
        remoteExtraDays: 0,
        spouseBirthSplitMode: true,
        spouseBirthDeliveryDate: "2026-04-05",
        spouseBirthSplits: [
          { id: "s1", startDate: "2026-04-06", days: 10 },
          { id: "s2", startDate: "2026-05-11", days: 10 },
        ],
      },
      customQuestion:
        "배우자 출산휴가 20일을 출산일로부터 120일 이내에 3회 분할 사용할 때 토·공휴일이 제외되나요?",
    }),
  },
  {
    id: "childcare_overtime",
    label: "육아시간 사용일 초과근무 문의",
    description: "1일 2시간 육아시간과 시간외근무 병행 여부",
    apply: (prev) => ({
      ...prev,
      category: "childcare_maternal_time",
      childcareTime: {
        ...prev.childcareTime,
        subtype: "childcare",
        startDate: "2026-04-06",
        requestedDays: 5,
        dailyHours: 2,
        usagePattern: "early_leave",
        childBirthYearMonth: "2020-08",
        usedChildcareMonths: 8,
        concurrentCheck: "overtime",
      },
      customQuestion:
        "육아시간(1일 2시간)을 사용한 날 초과근무(시간외근무)나 관내 출장이 가능한가요?",
    }),
  },
  {
    id: "sick_over_6_days",
    label: "일반병가 누계 7일(진단서 필수)",
    description: "기사용 5일 + 2일 신청 시 진단서 기준 확인",
    apply: (prev) => ({
      ...prev,
      category: "sick_official",
      sickOfficial: {
        ...prev.sickOfficial,
        subtype: "general_sick",
        startDate: "2026-05-11",
        requestedDays: 2,
        usedSickDaysThisYear: 5,
      },
      customQuestion:
        "연 누계 7일째 일반병가 사용 시 반드시 의사 진단서를 제출해야 하나요?",
    }),
  },
  {
    id: "family_care_paid3",
    label: "가족돌봄휴가(다자녀 유급 3일)",
    description: "자녀 2명 · 학교 행사/진료 유급 3일 + 무급 구분",
    apply: (prev) => ({
      ...prev,
      category: "family_care",
      familyCare: {
        startDate: "2026-05-18",
        requestedDays: 4,
        usedPaidDaysThisYear: 0,
        usedTotalDaysThisYear: 0,
        childrenCount: 2,
        isSingleParentOrDisabledChild: false,
        careReason: "child_school_event",
      },
      customQuestion:
        "자녀가 2명일 때 가족돌봄휴가 유급 3일 초과분은 무급으로 처리되나요?",
    }),
  },
  {
    id: "article41_summer",
    label: "방학 중 41조 연수 (5일)",
    description: "교육공무원법 제41조 근무지 외 연수 계획·보고 점검",
    apply: (prev) => ({
      ...prev,
      category: "article41_training",
      article41: {
        startDate: "2026-07-27",
        requestedDays: 5,
        isVacationPeriod: true,
        trainingType: "self_research",
        isOverseas: false,
      },
      customQuestion:
        "방학 중 교육공무원법 제41조 연수 신청 시 계획서와 결과보고서 제출 기준을 알려주세요.",
    }),
  },
];

export function useLeaveSimulator() {
  const [input, setInput] = useState<LeaveSimulationInput>(() => {
    const initial = createInitialSimulationInput();
    if (typeof window !== "undefined" && window.location.hash) {
      const restored = decodeAnonymousShareHash(window.location.hash, initial);
      if (restored) return restored;
    }
    return initial;
  });

  const [settings, setSettings] = useState<CustomRuleSettings>(
    DEFAULT_CUSTOM_RULE_SETTINGS
  );
  const [apiKey, setApiKeyState] = useState<string>("");
  const [vault, setVault] = useState<ManualVaultRecord | null>(null);
  const [classCoverages, setClassCoverages] = useState<ClassCoverageEntry[]>([]);
  const [historyEntries, setHistoryEntries] = useState<AuditHistoryEntry[]>([]);

  const [uploadProgress, setUploadProgress] = useState<UploadManualProgress | null>(
    null
  );
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [auditResult, setAuditResult] = useState<CombinedAiAuditResult | null>(null);
  const [auditSnapshotKey, setAuditSnapshotKey] = useState<string>("");
  const [auditProgress, setAuditProgress] = useState<AuditPipelineProgress | null>(
    null
  );
  const [auditError, setAuditError] = useState<string | null>(null);

  // 초기 로드 (API Key + IndexedDB Vault + 시도별 설정 + 검토 이력)
  useEffect(() => {
    setApiKeyState(loadSavedApiKey());
    void loadManualVault().then((record) => {
      if (record) setVault(record);
    });
    void loadCustomRuleSettings().then((loaded) => {
      setSettings(loaded);
    });
    void loadAuditHistory().then((items) => {
      setHistoryEntries(items);
    });
  }, []);

  // Layer 1: 100% 로컬 결정론적 즉시 계산
  const calcResult = useMemo(
    () => runLeaveSimulation(input, settings),
    [input, settings]
  );

  const currentSnapshotKey = useMemo(
    () =>
      JSON.stringify({
        cat: input.category,
        summary: calcResult.anonymousScenarioSummary,
        q: input.customQuestion ?? "",
        region: settings.regionName,
      }),
    [
      input.category,
      calcResult.anonymousScenarioSummary,
      input.customQuestion,
      settings.regionName,
    ]
  );

  const isAuditStale =
    auditResult !== null && auditSnapshotKey !== currentSnapshotKey;

  const hasMultipleScopes = useMemo(() => {
    if (!vault || vault.files.length < 2) return false;
    const scopes = new Set(vault.files.map((f) => f.scope ?? "moe"));
    return scopes.size >= 2;
  }, [vault]);

  const setCategory = useCallback((category: LeaveCategory) => {
    setInput((prev) => ({ ...prev, category }));
    setAuditError(null);
  }, []);

  const updateApiKey = useCallback((nextKey: string) => {
    const trimmed = nextKey.trim();
    setApiKeyState(trimmed);
    saveApiKey(trimmed);
  }, []);

  const updateSettings = useCallback(async (nextSettings: CustomRuleSettings) => {
    setSettings(nextSettings);
    await saveCustomRuleSettings(nextSettings);
  }, []);

  const handleUploadManualPdf = useCallback(
    async (file: File, scope: ManualDocumentScope = "moe") => {
      setUploadError(null);
      if (!apiKey) {
        setUploadError(
          "먼저 우측 상단 'API 키 · 기준 설정'에서 Google AI Studio API 키를 입력해 주세요."
        );
        return;
      }
      if (!file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf") {
        setUploadError(
          "교육부 또는 시도교육청 「교원 복무업무 처리요령」 PDF 파일만 업로드할 수 있습니다."
        );
        return;
      }
      try {
        const updatedVault = await uploadManualPdfToStore({
          apiKey,
          file,
          existingVault: vault,
          regionTag: settings.regionName,
          scope,
          onProgress: setUploadProgress,
        });
        setVault(updatedVault);
        await saveManualVault(updatedVault);
        setTimeout(() => setUploadProgress(null), 2000);
      } catch (err) {
        setUploadProgress(null);
        setUploadError(formatGeminiError(err));
      }
    },
    [apiKey, vault, settings.regionName]
  );

  const handleClearManualVault = useCallback(async () => {
    setUploadError(null);
    try {
      if (apiKey && vault?.storeName) {
        await deleteManualStore(apiKey, vault.storeName).catch(() => {
          // ignore remote deletion failure
        });
      }
      setVault(null);
      await saveManualVault(null);
    } catch (err) {
      setUploadError(formatGeminiError(err));
    }
  }, [apiKey, vault]);

  const handleRunAiAudit = useCallback(async () => {
    setAuditError(null);
    if (!apiKey) {
      setAuditError(
        "AI 근거 검색 및 검산을 실행하려면 먼저 Google AI Studio 무료 API 키를 설정해 주세요."
      );
      return;
    }
    try {
      const result = await runLeaveAuditPipeline({
        apiKey,
        manualStoreName: vault?.storeName ?? null,
        hasMultipleScopes,
        localResult: calcResult,
        customQuestion: input.customQuestion,
        onProgress: setAuditProgress,
      });
      setAuditResult(result);
      setAuditSnapshotKey(currentSnapshotKey);
      setTimeout(() => setAuditProgress(null), 1500);
    } catch (err) {
      setAuditProgress(null);
      setAuditError(formatGeminiError(err));
    }
  }, [
    apiKey,
    vault,
    hasMultipleScopes,
    calcResult,
    input.customQuestion,
    currentSnapshotKey,
  ]);

  const applyPreset = useCallback((preset: QuickScenarioPreset) => {
    setInput((prev) => preset.apply(prev));
    setAuditError(null);
  }, []);

  const getAnonymousShareUrl = useCallback(() => {
    const base =
      typeof window !== "undefined"
        ? `${window.location.origin}${window.location.pathname}`
        : "https://wbmaker2.github.io/leave-calc/";
    return buildAnonymousShareUrl(base, input);
  }, [input]);

  const handleSaveToHistory = useCallback(async () => {
    const entry: AuditHistoryEntry = {
      id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      savedAt: new Date().toISOString(),
      regionName: settings.regionName,
      input: { ...input, customQuestion: "" },
      calcResult,
      aiAudit: isAuditStale ? null : auditResult,
      classCoverages: classCoverages.length > 0 ? [...classCoverages] : undefined,
    };
    const next = await saveAuditHistoryEntry(entry);
    setHistoryEntries(next);
  }, [settings.regionName, input, calcResult, isAuditStale, auditResult, classCoverages]);

  const handleLoadFromHistory = useCallback((entry: AuditHistoryEntry) => {
    setInput(entry.input);
    setClassCoverages(entry.classCoverages ?? []);
    if (entry.aiAudit) {
      setAuditResult(entry.aiAudit);
      setAuditSnapshotKey(
        JSON.stringify({
          cat: entry.input.category,
          summary: entry.calcResult.anonymousScenarioSummary,
          q: entry.input.customQuestion ?? "",
          region: entry.regionName,
        })
      );
    } else {
      setAuditResult(null);
    }
  }, []);

  const handleDeleteHistory = useCallback(async (id: string) => {
    const next = await deleteAuditHistoryEntry(id);
    setHistoryEntries(next);
  }, []);

  const handleClearHistory = useCallback(async () => {
    await clearAuditHistory();
    setHistoryEntries([]);
  }, []);

  return {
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
  };
}
