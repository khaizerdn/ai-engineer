import { DEFAULT_RULES, type Rules } from "@/core/rules";

/** What the office manager can change in the Settings panel. Saved on this computer only. */
export interface Settings {
  /** Status name -> stuck after this many days. Only open statuses. */
  thresholds: Record<string, number>;
  /** Stuck-after days for statuses the rules do not know. */
  unknownStatusDays: number | null;
}

export const SETTINGS_KEY = "stuck-candidates:settings:v1";

export const EMPTY_SETTINGS: Settings = {
  thresholds: {},
  unknownStatusDays: null,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validDays(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 365;
}

/** Turn whatever was stored into valid settings. Anything that looks wrong is dropped. */
export function sanitizeSettings(input: unknown): Settings {
  const out: Settings = structuredClone(EMPTY_SETTINGS);
  if (!isRecord(input)) return out;

  if (isRecord(input.thresholds)) {
    for (const [status, days] of Object.entries(input.thresholds)) {
      if (validDays(days)) out.thresholds[status] = days;
    }
  }
  if (validDays(input.unknownStatusDays)) out.unknownStatusDays = input.unknownStatusDays;
  return out;
}

export function loadSettings(): Settings {
  if (typeof window === "undefined") return structuredClone(EMPTY_SETTINGS);
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return structuredClone(EMPTY_SETTINGS);
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    // Bad JSON or storage blocked: start from the defaults.
    return structuredClone(EMPTY_SETTINGS);
  }
}

export function saveSettings(settings: Settings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage full or blocked (private browsing). Settings still work for this visit.
  }
}

/** The built-in rules with the saved settings applied on top. Never changes DEFAULT_RULES. */
export function applySettings(settings: Settings, base: Rules = DEFAULT_RULES): Rules {
  const rules = structuredClone(base);
  for (const status of rules.statuses) {
    if (status.closed) continue;
    const days = settings.thresholds[status.name];
    if (validDays(days)) status.stuckAfterDays = days;
  }
  if (validDays(settings.unknownStatusDays)) {
    rules.unknownStatus.stuckAfterDays = settings.unknownStatusDays;
  }
  return rules;
}

/** Put the time limits back to the built-in rules. */
export function resetRuleSettings(settings: Settings): Settings {
  return { ...settings, thresholds: {}, unknownStatusDays: null };
}
