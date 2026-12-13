"use client";

import { useRef, useState } from "react";
import { FileSpreadsheet, Loader2, ShieldCheck, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface UploadDropzoneProps {
  onFile: (file: File) => void;
  onTrySample: () => void;
  busy?: boolean;
}

export function UploadDropzone({ onFile, onTrySample, busy = false }: UploadDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function pick(files: FileList | null) {
    const file = files?.[0];
    if (file) onFile(file);
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-2 text-center">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Stuck candidates</h1>
        <p className="text-lg text-muted-foreground">
          Drop in this week&apos;s applicant export to get each hiring manager&apos;s stuck list and an
          email ready to send.
        </p>
      </div>

      <div
        data-testid="dropzone"
        onDragEnter={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
          if (!dragging) setDragging(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          pick(e.dataTransfer.files);
        }}
        className={cn(
          "flex min-h-72 flex-col items-center justify-center gap-5 rounded-2xl border-2 border-dashed bg-card px-6 py-12 text-center transition-colors",
          dragging ? "border-primary bg-primary/5" : "border-border",
        )}
      >
        <div className="flex size-16 items-center justify-center rounded-full bg-primary/10 text-primary">
          {busy ? (
            <Loader2 className="size-8 animate-spin" aria-hidden />
          ) : (
            <FileSpreadsheet className="size-8" aria-hidden />
          )}
        </div>
        <div className="flex flex-col gap-1">
          <p className="text-xl font-medium">
            {dragging ? "Let go to open the file" : "Drag the CSV file here"}
          </p>
          <p className="text-muted-foreground">or</p>
        </div>
        <Button
          size="lg"
          className="h-11 px-5 text-base"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
        >
          <Upload aria-hidden />
          Choose CSV file
        </Button>
        <input
          ref={inputRef}
          data-testid="file-input"
          type="file"
          accept=".csv,text/csv,.txt"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            pick(e.target.files);
            // Allow choosing the same file again later.
            e.target.value = "";
          }}
        />
      </div>

      <div className="flex flex-col items-center gap-3 text-center">
        <Button
          variant="link"
          data-testid="try-sample"
          className="h-auto p-0 text-base"
          onClick={onTrySample}
          disabled={busy}
        >
          Try the sample file
        </Button>
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <ShieldCheck className="size-4 shrink-0 text-primary" aria-hidden />
          Your file stays on this computer. Nothing is uploaded.
        </p>
      </div>
    </div>
  );
}
