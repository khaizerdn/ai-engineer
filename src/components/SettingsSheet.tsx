"use client";

import { useId, useState } from "react";
import { RotateCcw } from "lucide-react";
import { DEFAULT_RULES } from "@/core/rules";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { resetRuleSettings, type Settings } from "@/lib/settings";

interface SettingsSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Hiring manager display names found in the file (Unassigned excluded). */
  managerNames: string[];
  settings: Settings;
  onChange: (settings: Settings) => void;
}

export function SettingsSheet({ open, onOpenChange, managerNames, settings, onChange }: SettingsSheetProps) {
  // Bumped on reset so the number boxes show the default values again.
  const [resetCount, setResetCount] = useState(0);
  const openStatuses = DEFAULT_RULES.statuses.filter((s) => !s.closed);

  function setEmail(name: string, email: string) {
    const managerEmails = { ...settings.managerEmails };
    if (email.trim()) managerEmails[name] = email;
    else delete managerEmails[name];
    onChange({ ...settings, managerEmails });
  }

  function setThreshold(status: string, days: number) {
    onChange({ ...settings, thresholds: { ...settings.thresholds, [status]: days } });
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-md">
        <SheetHeader className="border-b">
          <SheetTitle className="text-lg">Settings</SheetTitle>
          <SheetDescription>
            Saved on this computer only. Changes update the lists straight away.
          </SheetDescription>
        </SheetHeader>

        <div className="flex flex-col gap-8 p-4" key={resetCount}>
          <fieldset className="flex flex-col gap-4">
            <legend className="mb-1 text-base font-semibold">Hiring manager email addresses</legend>
            {managerNames.length === 0 && (
              <p className="text-sm text-muted-foreground">No hiring managers were found in this file.</p>
            )}
            {managerNames.map((name) => (
              <TextField
                key={name}
                label={name}
                type="email"
                placeholder="name@company.com"
                autoComplete="off"
                value={settings.managerEmails[name] ?? ""}
                onChange={(v) => setEmail(name, v)}
              />
            ))}
          </fieldset>

          <fieldset className="flex flex-col gap-4">
            <legend className="mb-1 text-base font-semibold">Email sign-off</legend>
            <TextField
              label="Your name"
              placeholder="e.g. Sam"
              autoComplete="name"
              value={settings.senderName}
              onChange={(senderName) => onChange({ ...settings, senderName })}
            />
          </fieldset>

          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1 text-base font-semibold">When is a candidate stuck?</legend>
            <p className="text-sm text-muted-foreground">
              A candidate is stuck after waiting more than this many days in a status.
            </p>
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

          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1 text-base font-semibold">Read dates like 03/04/2026 as</legend>
            {(
              [
                ["MDY", "Month first: 4 March 2026 (US style)"],
                ["DMY", "Day first: 3 April 2026"],
              ] as const
            ).map(([value, label]) => (
              <label key={value} className="flex min-h-9 cursor-pointer items-center gap-3 text-sm">
                <input
                  type="radio"
                  name="date-order"
                  value={value}
                  checked={(settings.dateOrder ?? DEFAULT_RULES.dateOrder) === value}
                  onChange={() => onChange({ ...settings, dateOrder: value })}
                  className="size-4 accent-primary"
                />
                {label}
              </label>
            ))}
            <p className="text-xs text-muted-foreground">
              Used only when the file itself does not make it clear.
            </p>
          </fieldset>
        </div>

        <SheetFooter className="border-t">
          <Button
            variant="outline"
            onClick={() => {
              onChange(resetRuleSettings(settings));
              setResetCount((n) => n + 1);
            }}
          >
            <RotateCcw aria-hidden />
            Reset to defaults
          </Button>
          <p className="text-xs text-muted-foreground">
            Resets the time limits and date reading. Email addresses and your name are kept.
          </p>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

function TextField({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  autoComplete?: string;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type={type}
        value={value}
        placeholder={placeholder}
        autoComplete={autoComplete}
        onChange={(e) => onChange(e.target.value)}
        className="h-10"
      />
    </div>
  );
}

function DaysField({ label, value, onChange }: { label: string; value: number; onChange: (days: number) => void }) {
  const id = useId();
  // Keep what is typed, even half-typed or empty, and only pass on whole numbers 0-365.
  const [text, setText] = useState(String(value));
  return (
    <div className="flex items-center justify-between gap-3">
      <Label htmlFor={id} className="font-normal">
        {label}
        <span className="sr-only"> (days)</span>
      </Label>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          type="number"
          inputMode="numeric"
          min={0}
          max={365}
          step={1}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            const n = Number(e.target.value);
            if (e.target.value !== "" && Number.isInteger(n) && n >= 0 && n <= 365) onChange(n);
          }}
          onBlur={() => setText(String(value))}
          className="h-10 w-20 text-right"
        />
        <span className="w-8 text-sm text-muted-foreground" aria-hidden>
          days
        </span>
      </div>
    </div>
  );
}
