"use client";

import { useId, useState } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";
import { DEFAULT_RULES } from "@/core/rules";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { resetRuleSettings, type Settings } from "@/lib/settings";

interface SettingsSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  settings: Settings;
  onChange: (settings: Settings) => void;
}

export function SettingsSheet({ open, onOpenChange, settings, onChange }: SettingsSheetProps) {
  // Bumped on reset so the number boxes show the default values again.
  const [resetCount, setResetCount] = useState(0);
  const openStatuses = DEFAULT_RULES.statuses.filter((s) => !s.closed);

  function setThreshold(status: string, days: number) {
    onChange({ ...settings, thresholds: { ...settings.thresholds, [status]: days } });
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-md">
        <SheetHeader className="flex-row items-center gap-3 border-b pr-12">
          <SheetTitle className="text-lg">Settings</SheetTitle>
          <SheetDescription className="sr-only">Time limits for when a candidate is stuck</SheetDescription>
          <Button
            variant="outline"
            size="sm"
            className="ml-auto"
            title="Put every time limit back to the built-in value"
            onClick={() => {
              onChange(resetRuleSettings(settings));
              setResetCount((n) => n + 1);
            }}
          >
            <RotateCcw aria-hidden />
            Reset
          </Button>
        </SheetHeader>

        <div className="flex flex-col gap-8 p-4" key={resetCount}>
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1 text-base font-semibold">When is a candidate stuck?</legend>
            {openStatuses.map((status) => (
              <DaysField
                key={status.name}
                label={status.name}
                value={settings.thresholds[status.name] ?? status.stuckAfterDays ?? 7}
                onChange={(days) => setThreshold(status.name, days)}
              />
            ))}
            <DaysField
              label="Any other status"
              value={settings.unknownStatusDays ?? DEFAULT_RULES.unknownStatus.stuckAfterDays}
              onChange={(days) => onChange({ ...settings, unknownStatusDays: days })}
            />
          </fieldset>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function DaysField({ label, value, onChange }: { label: string; value: number; onChange: (days: number) => void }) {
  const id = useId();
  // Keep what is typed, even half-typed or empty, and only pass on whole numbers 0-365.
  const [text, setText] = useState(String(value));
  const set = (n: number) => {
    const days = Math.min(365, Math.max(0, n));
    setText(String(days));
    onChange(days);
  };
  return (
    <div className="flex items-center justify-between gap-3">
      <Label htmlFor={id} className="font-normal">
        {label}
        <span className="sr-only"> (days)</span>
      </Label>
      <div className="flex items-center gap-2">
        <div className="flex h-9 items-center overflow-hidden rounded-lg border border-zinc-200 bg-white focus-within:border-zinc-400 focus-within:ring-2 focus-within:ring-zinc-200">
          <button
            type="button"
            aria-label={`One day less for ${label}`}
            onClick={() => set(value - 1)}
            disabled={value <= 0}
            className="grid h-full w-8 place-items-center text-zinc-500 hover:bg-zinc-50 hover:text-zinc-900 disabled:opacity-40"
          >
            <Minus className="size-3.5" aria-hidden />
          </button>
          <input
            id={id}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            value={text}
            onChange={(e) => {
              const v = e.target.value.replace(/[^0-9]/g, "");
              setText(v);
              const n = Number(v);
              if (v !== "" && n >= 0 && n <= 365) onChange(n);
            }}
            onBlur={() => setText(String(value))}
            className="h-full w-10 border-x border-zinc-200 bg-transparent text-center text-sm tabular-nums outline-none"
          />
          <button
            type="button"
            aria-label={`One day more for ${label}`}
            onClick={() => set(value + 1)}
            disabled={value >= 365}
            className="grid h-full w-8 place-items-center text-zinc-500 hover:bg-zinc-50 hover:text-zinc-900 disabled:opacity-40"
          >
            <Plus className="size-3.5" aria-hidden />
          </button>
        </div>
        <span className="w-8 text-sm text-muted-foreground" aria-hidden>
          days
        </span>
      </div>
    </div>
  );
}
