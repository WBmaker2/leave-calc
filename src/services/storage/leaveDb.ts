import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { DEFAULT_CUSTOM_RULE_SETTINGS } from "../../constants/leaveRuleTables";
import type {
  AnnualLedgerRecord,
  AuditHistoryEntry,
  CustomRuleSettings,
  ManualVaultRecord,
} from "../../types/leaveCalc";
import type { TimeLeaveEntry } from "../calc/timeLeaveConverter";

interface LeaveCalcDbSchema extends DBSchema {
  kv: {
    key: string;
    value: unknown;
  };
}

const DB_NAME = "leave-calc-db";
const DB_VERSION = 1;
const STORE_KV = "kv";

const KEY_MANUAL_VAULT = "manual_vault_record";
const KEY_CUSTOM_SETTINGS = "custom_rule_settings";
const KEY_AUDIT_HISTORY = "audit_history_entries";
const KEY_ANNUAL_LEDGER = "annual_ledger_records";
const KEY_TIME_ENTRIES = "time_leave_entries";
const LS_API_KEY = "leave_calc_gemini_api_key";
const LS_THEME = "leave_calc_theme_mode";
const MAX_HISTORY_ITEMS = 30;

export type ThemeMode = "light" | "dark";

let dbPromise: Promise<IDBPDatabase<LeaveCalcDbSchema>> | null = null;

function getDb(): Promise<IDBPDatabase<LeaveCalcDbSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<LeaveCalcDbSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_KV)) {
          db.createObjectStore(STORE_KV);
        }
      },
    });
  }
  return dbPromise;
}

export function loadSavedApiKey(): string {
  try {
    return window.localStorage.getItem(LS_API_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveApiKey(apiKey: string): void {
  try {
    const trimmed = apiKey.trim();
    if (trimmed) {
      window.localStorage.setItem(LS_API_KEY, trimmed);
    } else {
      window.localStorage.removeItem(LS_API_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function loadThemePreference(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(LS_THEME);
    if (saved === "dark" || saved === "light") return saved;
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-color-scheme: dark)").matches
    ) {
      return "dark";
    }
  } catch {
    // ignore
  }
  return "light";
}

export function saveThemePreference(mode: ThemeMode): void {
  try {
    window.localStorage.setItem(LS_THEME, mode);
  } catch {
    // ignore
  }
}

export async function loadManualVault(): Promise<ManualVaultRecord | null> {
  try {
    const db = await getDb();
    const record = (await db.get(STORE_KV, KEY_MANUAL_VAULT)) as
      | ManualVaultRecord
      | undefined;
    if (!record) return null;
    return {
      ...record,
      files: (record.files ?? []).map((f) => ({
        ...f,
        scope: f.scope ?? "moe",
      })),
    };
  } catch {
    return null;
  }
}

export async function saveManualVault(record: ManualVaultRecord | null): Promise<void> {
  const db = await getDb();
  if (record === null) {
    await db.delete(STORE_KV, KEY_MANUAL_VAULT);
  } else {
    await db.put(STORE_KV, record, KEY_MANUAL_VAULT);
  }
}

export async function loadCustomRuleSettings(): Promise<CustomRuleSettings> {
  try {
    const db = await getDb();
    const saved = (await db.get(STORE_KV, KEY_CUSTOM_SETTINGS)) as
      | Partial<CustomRuleSettings>
      | undefined;
    if (!saved) return { ...DEFAULT_CUSTOM_RULE_SETTINGS };
    return {
      ...DEFAULT_CUSTOM_RULE_SETTINGS,
      ...saved,
      extraHolidays: Array.isArray(saved.extraHolidays) ? saved.extraHolidays : [],
      extraHolidayLabels: saved.extraHolidayLabels ?? {},
    };
  } catch {
    return { ...DEFAULT_CUSTOM_RULE_SETTINGS };
  }
}

export async function saveCustomRuleSettings(settings: CustomRuleSettings): Promise<void> {
  const db = await getDb();
  await db.put(STORE_KV, settings, KEY_CUSTOM_SETTINGS);
}

export async function loadAuditHistory(): Promise<AuditHistoryEntry[]> {
  try {
    const db = await getDb();
    const list = (await db.get(STORE_KV, KEY_AUDIT_HISTORY)) as
      | AuditHistoryEntry[]
      | undefined;
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export async function saveAuditHistoryEntry(
  entry: AuditHistoryEntry
): Promise<AuditHistoryEntry[]> {
  const existing = await loadAuditHistory();
  const next = [entry, ...existing.filter((item) => item.id !== entry.id)].slice(
    0,
    MAX_HISTORY_ITEMS
  );
  const db = await getDb();
  await db.put(STORE_KV, next, KEY_AUDIT_HISTORY);
  return next;
}

export async function deleteAuditHistoryEntry(id: string): Promise<AuditHistoryEntry[]> {
  const existing = await loadAuditHistory();
  const next = existing.filter((item) => item.id !== id);
  const db = await getDb();
  await db.put(STORE_KV, next, KEY_AUDIT_HISTORY);
  return next;
}

export async function clearAuditHistory(): Promise<void> {
  const db = await getDb();
  await db.delete(STORE_KV, KEY_AUDIT_HISTORY);
}

export async function loadAnnualLedger(): Promise<AnnualLedgerRecord[]> {
  try {
    const db = await getDb();
    const list = (await db.get(STORE_KV, KEY_ANNUAL_LEDGER)) as
      | AnnualLedgerRecord[]
      | undefined;
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export async function saveAnnualLedgerRecord(
  record: AnnualLedgerRecord
): Promise<AnnualLedgerRecord[]> {
  const existing = await loadAnnualLedger();
  const next = [record, ...existing.filter((item) => item.id !== record.id)];
  const db = await getDb();
  await db.put(STORE_KV, next, KEY_ANNUAL_LEDGER);
  return next;
}

export async function deleteAnnualLedgerRecord(
  id: string
): Promise<AnnualLedgerRecord[]> {
  const existing = await loadAnnualLedger();
  const next = existing.filter((item) => item.id !== id);
  const db = await getDb();
  await db.put(STORE_KV, next, KEY_ANNUAL_LEDGER);
  return next;
}

export async function replaceAnnualLedger(
  records: AnnualLedgerRecord[]
): Promise<AnnualLedgerRecord[]> {
  const db = await getDb();
  await db.put(STORE_KV, records, KEY_ANNUAL_LEDGER);
  return records;
}

export async function loadTimeLeaveEntries(): Promise<TimeLeaveEntry[] | null> {
  try {
    const db = await getDb();
    const list = (await db.get(STORE_KV, KEY_TIME_ENTRIES)) as
      | TimeLeaveEntry[]
      | undefined;
    return Array.isArray(list) ? list : null;
  } catch {
    return null;
  }
}

export async function saveTimeLeaveEntries(entries: TimeLeaveEntry[]): Promise<void> {
  const db = await getDb();
  await db.put(STORE_KV, entries, KEY_TIME_ENTRIES);
}
