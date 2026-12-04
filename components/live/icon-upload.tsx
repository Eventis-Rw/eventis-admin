"use client";

import { useEffect, useRef, useState } from "react";
import { ImageOff, Upload } from "lucide-react";

import { Button } from "@/components/ui/button";

/**
 * File input + local object-URL preview. The parent form holds the actual
 * File and sends it to the create/update server action alongside the other
 * fields; this component never uploads anything itself.
 */
export function IconUpload({
  existingUrl,
  onChange,
}: {
  existingUrl?: string | null;
  onChange: (file: File | null) => void;
}) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(existingUrl ?? null);
  const objectUrlRef = useRef<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(
    () => () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    },
    [],
  );

  function pick(file: File | null) {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    if (file) {
      const url = URL.createObjectURL(file);
      objectUrlRef.current = url;
      setPreviewUrl(url);
    } else {
      setPreviewUrl(existingUrl ?? null);
    }
    onChange(file);
  }

  return (
    <div className="flex items-center gap-3">
      <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-muted">
        {previewUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- object/remote URL, not optimizable
          <img src={previewUrl} alt="Gift icon preview" className="h-full w-full object-cover" />
        ) : (
          <ImageOff className="h-5 w-5 text-muted-foreground" aria-hidden />
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(event) => pick(event.target.files?.[0] ?? null)}
      />
      <Button type="button" variant="secondary" size="sm" onClick={() => inputRef.current?.click()}>
        <Upload className="h-3.5 w-3.5" />
        {previewUrl ? "Replace icon" : "Upload icon"}
      </Button>
    </div>
  );
}
