import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { DEFAULT_CUSTOM_RULE_SETTINGS } from "../../constants/leaveRuleTables";
import type { CustomRuleSettings, ManualVaultRecord } from "../../types/leaveCalc";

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
const LS_API_KEY = "leave_calc_gemini_api_key";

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
    // ignore storage errors in restricted contexts
  }
}

export async function loadManualVault(): Promise<ManualVaultRecord | null> {
  try {
    const db = await getDb();
    const record = await db.get(STORE_KV, KEY_MANUAL_VAULT);
    return (record as ManualVaultRecord | undefined) ?? null;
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
    };
  } catch {
    return { ...DEFAULT_CUSTOM_RULE_SETTINGS };
  }
}

export async function saveCustomRuleSettings(settings: CustomRuleSettings): Promise<void> {
  const db = await getDb();
  await db.put(STORE_KV, settings, KEY_CUSTOM_SETTINGS);
}
