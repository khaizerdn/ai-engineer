import { DEFAULT_RULES, type Rules } from "@/core/rules";

/** What the office manager can change in the Settings panel. Saved on this computer only. */
export interface Settings {
  /** Hiring manager name (as shown in the file) -> email address. */
  managerEmails: Record<string, string>;
  /** Name used to sign off the emails. */
  senderName: string;
  /** Status name -> stuck after this many days. Only open statuses. */
  thresholds: Record<string, number>;
  /** Stuck-after days for statuses the rules do not know. */
  unknownStatusDays: number | null;
  /** How to read dates like 03/04/2026. null means use the default rules. */
  dateOrder: "MDY" | "DMY" | null;
}

export const SETTINGS_KEY = "stuck-candidates:settings:v1";

export const EMPTY_SETTINGS: Settings = {
  managerEmails: {},
  senderName: "",
  thresholds: {},
  unknownStatusDays: null,
  dateOrder: null,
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

  if (isRecord(input.managerEmails)) {
    for (const [name, email] of Object.entries(input.managerEmails)) {
      if (typeof email === "string" && email.trim()) out.managerEmails[name] = email.trim();
    }
  }
  if (typeof input.senderName === "string") out.senderName = input.senderName;
  if (isRecord(input.thresholds)) {
    for (const [status, days] of Object.entries(input.thresholds)) {
      if (validDays(days)) out.thresholds[status] = days;
    }
  }
  if (validDays(input.unknownStatusDays)) out.unknownStatusDays = input.unknownStatusDays;
  if (input.dateOrder === "MDY" || input.dateOrder === "DMY") out.dateOrder = input.dateOrder;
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
  rules.managerEmails = { ...rules.managerEmails };
  for (const [name, email] of Object.entries(settings.managerEmails)) {
    if (email.trim()) rules.managerEmails[name] = email.trim();
  }
  for (const status of rules.statuses) {
    if (status.closed) continue;
    const days = settings.thresholds[status.name];
    if (validDays(days)) status.stuckAfterDays = days;
  }
  if (validDays(settings.unknownStatusDays)) {
    rules.unknownStatus.stuckAfterDays = settings.unknownStatusDays;
  }
  if (settings.dateOrder) rules.dateOrder = settings.dateOrder;
  return rules;
}

/** Keep names and emails; put time limits and date reading back to the built-in rules. */
export function resetRuleSettings(settings: Settings): Settings {
  return { ...settings, thresholds: {}, unknownStatusDays: null, dateOrder: null };
}
