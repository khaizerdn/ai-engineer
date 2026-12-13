import type { DayNumber } from "./types";

const MS_PER_DAY = 86_400_000;

const MONTHS: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export type DateOrder = "MDY" | "DMY";

/** Build a day number from a calendar date, or null if the date does not exist (e.g. 31 Feb). */
export function dayFromParts(year: number, month: number, day: number): DayNumber | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (year < 1900 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const ms = Date.UTC(year, month - 1, day);
  const d = new Date(ms);
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return Math.round(ms / MS_PER_DAY);
}

export function dayToParts(day: DayNumber): { year: number; month: number; day: number; weekday: number } {
  const d = new Date(day * MS_PER_DAY);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), weekday: d.getUTCDay() };
}

/** "2026-11-30" */
export function dayToISO(day: DayNumber): string {
  const p = dayToParts(day);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** Parse "2026-11-30" (as produced by <input type="date">). */
export function dayFromISO(iso: string): DayNumber | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  return m ? dayFromParts(+m[1], +m[2], +m[3]) : null;
}

/** "Mon 30 Nov 2026": unambiguous in every country. */
export function formatDay(day: DayNumber): string {
  const p = dayToParts(day);
  return `${WEEKDAY_SHORT[p.weekday]} ${p.day} ${MONTH_SHORT[p.month - 1]} ${p.year}`;
}

/** Today's date on the user's own computer clock. */
export function todayDay(now: Date = new Date()): DayNumber {
  return dayFromParts(now.getFullYear(), now.getMonth() + 1, now.getDate())!;
}

const ISO_RE = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[t\s].*)?$/;
const NUMERIC_RE = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?:[t\s,].*)?$/i;
const DAY_MONTH_YEAR_RE = /^(\d{1,2})(?:st|nd|rd|th)?[\s\-/.]+([a-z]+)\.?,?[\s\-/.]+(\d{4}|\d{2})(?:[t\s,].*)?$/;
const MONTH_DAY_YEAR_RE = /^([a-z]+)\.?[\s\-/.]+(\d{1,2})(?:st|nd|rd|th)?,?[\s\-/.]+(\d{4}|\d{2})(?:[t\s,].*)?$/;
const EXCEL_SERIAL_RE = /^(\d{5})(?:\.\d+)?$/;
const LEADING_WEEKDAY_RE = /^(mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)[a-z]*\.?,?\s+/;

function fullYear(y: string): number {
  return y.length === 2 ? 2000 + Number(y) : Number(y);
}

/** For a date like 03/04/2026, which part is the month? Returns null for anything else. */
export function numericDateParts(raw: string): { first: number; second: number } | null {
  const m = NUMERIC_RE.exec(raw.trim());
  return m ? { first: Number(m[1]), second: Number(m[2]) } : null;
}

/**
 * Read one date value. Understands:
 * 2026-11-10, 2026/11/10, 12 Nov 2026, 12-Nov-26, November 12, 2026, Mon 12 Nov 2026,
 * 11/12/2026, 11.12.26, and Excel day serials such as 46336.
 * Numeric dates use `order`, unless one part is above 12, which settles it.
 */
export function parseDate(raw: string, order: DateOrder): DayNumber | null {
  let s = raw.trim().toLowerCase();
  if (!s) return null;
  s = s.replace(LEADING_WEEKDAY_RE, "");

  let m = ISO_RE.exec(s);
  if (m) return dayFromParts(+m[1], +m[2], +m[3]);

  m = NUMERIC_RE.exec(s);
  if (m) {
    const a = +m[1];
    const b = +m[2];
    const y = fullYear(m[3]);
    if (a > 12 && b <= 12) return dayFromParts(y, b, a);
    if (b > 12 && a <= 12) return dayFromParts(y, a, b);
    return order === "MDY" ? dayFromParts(y, a, b) : dayFromParts(y, b, a);
  }

  m = DAY_MONTH_YEAR_RE.exec(s);
  if (m && MONTHS[m[2]]) return dayFromParts(fullYear(m[3]), MONTHS[m[2]], +m[1]);

  m = MONTH_DAY_YEAR_RE.exec(s);
  if (m && MONTHS[m[1]]) return dayFromParts(fullYear(m[3]), MONTHS[m[1]], +m[2]);

  m = EXCEL_SERIAL_RE.exec(s);
  if (m) {
    const serial = Number(m[1]);
    // Excel counts days from 30 Dec 1899; day number 25569 is 1 Jan 1970.
    if (serial >= 20000 && serial <= 80000) return serial - 25569;
  }

  return null;
}

export interface DateOrderDecision {
  order: DateOrder;
  /** "file" when the file's own dates settled it, "settings" when we fell back to the rules. */
  source: "file" | "settings";
  /** True when some dates prove month-first and others prove day-first. */
  mixed: boolean;
  /** Values like 03/04/2026 that could be read either way. */
  ambiguousCount: number;
}

/**
 * Decide whether 03/04/2026 means 4 March or 3 April for this file,
 * by looking for values that can only be read one way (like 11/18/2026).
 */
export function decideDateOrder(values: string[], fallback: DateOrder): DateOrderDecision {
  let mdy = 0;
  let dmy = 0;
  let ambiguous = 0;
  for (const v of values) {
    const p = numericDateParts(v);
    if (!p) continue;
    if (p.first > 12 && p.second <= 12) dmy++;
    else if (p.second > 12 && p.first <= 12) mdy++;
    else if (p.first !== p.second && p.first <= 12 && p.second <= 12) ambiguous++;
  }
  if (mdy > 0 && dmy === 0) return { order: "MDY", source: "file", mixed: false, ambiguousCount: ambiguous };
  if (dmy > 0 && mdy === 0) return { order: "DMY", source: "file", mixed: false, ambiguousCount: ambiguous };
  if (mdy > 0 && dmy > 0) {
    return { order: mdy >= dmy ? "MDY" : "DMY", source: "file", mixed: true, ambiguousCount: ambiguous };
  }
  return { order: fallback, source: "settings", mixed: false, ambiguousCount: ambiguous };
}
