import type { ClassifiedApplication, Verdict } from "@/core/types";

/** "Kai Lopez" -> "KL"; "Lopez, Kai" -> "LK". */
export function initials(name: string): string {
  const parts = name.split(/[\s,]+/).filter(Boolean);
  return parts.slice(0, 2).map((p) => p[0]!.toUpperCase()).join("") || "?";
}

const AVATAR_COLOURS = [
  "bg-violet-500",
  "bg-sky-500",
  "bg-emerald-500",
  "bg-orange-500",
  "bg-rose-500",
  "bg-fuchsia-500",
  "bg-teal-500",
  "bg-indigo-500",
];

/** The same name always gets the same colour. */
export function avatarColour(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_COLOURS[h % AVATAR_COLOURS.length]!;
}

const STATUS_DOTS: Record<string, string> = {
  "new candidate": "bg-zinc-400",
  "send assessment": "bg-sky-500",
  "assessment completed": "bg-emerald-500",
  "interview requested": "bg-orange-500",
  "interview scheduled": "bg-violet-500",
  "offer sent": "bg-pink-500",
  rejected: "bg-zinc-300",
  hired: "bg-emerald-700",
  withdrawn: "bg-zinc-300",
};

export function statusDot(status: string): string {
  return STATUS_DOTS[status.toLowerCase()] ?? "bg-zinc-300";
}

export type TypeKey = Verdict["kind"];

export { TYPE_LABELS } from "@/core/table";

export const TYPE_TAG: Record<TypeKey, string> = {
  stuck: "bg-red-50 text-red-700 ring-red-200",
  needsDate: "bg-amber-50 text-amber-800 ring-amber-200",
  waiting: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  closed: "bg-zinc-100 text-zinc-600 ring-zinc-200",
};

/** Text and colour for the "Days waiting" badge. Colour deepens with days past the limit. */
export function daysBadge(app: ClassifiedApplication): { text: string; className: string; title?: string } {
  const v = app.verdict;
  if (v.kind === "stuck") {
    const over = v.days - v.thresholdDays;
    const className =
      over >= 10
        ? "bg-red-100 text-red-800"
        : over >= 5
          ? "bg-orange-100 text-orange-800"
          : over >= 2
            ? "bg-amber-100 text-amber-800"
            : "bg-yellow-50 text-yellow-800";
    return { text: `${v.days} ${v.days === 1 ? "day" : "days"}`, className, title: `Limit is ${v.thresholdDays} days` };
  }
  if (v.kind === "waiting") {
    return {
      text: `${v.days} ${v.days === 1 ? "day" : "days"}`,
      className: "bg-zinc-100 text-zinc-600",
      title: `Limit is ${v.thresholdDays} days`,
    };
  }
  if (v.kind === "needsDate") return { text: "No date", className: "bg-amber-50 text-amber-800" };
  return { text: "—", className: "text-zinc-400" };
}
