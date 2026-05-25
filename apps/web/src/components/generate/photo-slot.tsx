'use client';

import { useRef, useState } from 'react';
import Image from 'next/image';
import { Camera, Loader2, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { resizeImage, uploadToFalStorage } from '@/lib/image-upload';

export interface SlotState {
  url: string | null;
  uploading: boolean;
  error: string | null;
  previewUrl: string | null; // local blob URL for instant preview
}

export const EMPTY_SLOT: SlotState = {
  url: null,
  uploading: false,
  error: null,
  previewUrl: null,
};

export function PhotoSlot({
  index,
  label,
  hint,
  required,
  state,
  onChange,
  compact = false,
}: {
  index: number;
  label: string;
  hint: string;
  required: boolean;
  state: SlotState;
  onChange: (next: SlotState) => void;
  /** Secondary/optional slot: smaller, toned-down. */
  compact?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);

  async function handleFile(file: File) {
    const previewUrl = URL.createObjectURL(file);
    onChange({ url: null, uploading: true, error: null, previewUrl });
    try {
      const resized = await resizeImage(file);
      const url = await uploadToFalStorage(resized);
      onChange({ url, uploading: false, error: null, previewUrl });
    } catch (err) {
      URL.revokeObjectURL(previewUrl);
      onChange({
        url: null,
        uploading: false,
        error: (err as Error).message,
        previewUrl: null,
      });
    }
  }

  function reset() {
    if (state.previewUrl) URL.revokeObjectURL(state.previewUrl);
    onChange(EMPTY_SLOT);
    if (inputRef.current) inputRef.current.value = '';
  }

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) void handleFile(file);
  }

  return (
    <div className="flex flex-col gap-1.5">
      {/* Fixed-height label row so the photo boxes always line up across columns,
          regardless of whether a label wraps to one or two lines. */}
      <div
        className={cn(
          'flex items-start font-medium leading-tight',
          compact ? 'min-h-[2rem] text-xs' : 'min-h-[2.5rem] text-sm',
        )}
      >
        <span>
          <span className="text-muted-foreground">#{index + 1}</span> · {label}
          {required && <span className="ml-1 text-destructive">*</span>}
        </span>
      </div>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          const file = e.dataTransfer.files?.[0];
          if (file) void handleFile(file);
        }}
        className={cn(
          'group relative flex aspect-[4/5] w-full flex-col items-center justify-center overflow-hidden rounded-xl border-2 border-dashed transition-colors',
          drag
            ? 'border-primary bg-primary/5'
            : state.previewUrl
              ? 'border-primary/40 bg-muted'
              : 'border-input bg-muted/40 hover:border-primary/40 hover:bg-muted',
        )}
      >
        {state.previewUrl ? (
          <>
            <Image
              src={state.previewUrl}
              alt={label}
              fill
              sizes="200px"
              className="object-cover"
              unoptimized
            />
            {state.uploading && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                <Loader2 className="h-5 w-5 animate-spin text-white" />
              </div>
            )}
            {!state.uploading && state.url && (
              <span
                onClick={(e) => {
                  e.stopPropagation();
                  reset();
                }}
                className="absolute right-1 top-1 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-black/70 text-white opacity-0 transition-opacity group-hover:opacity-100"
              >
                <X className="h-3 w-3" />
              </span>
            )}
          </>
        ) : (
          <div className="flex flex-col items-center gap-1.5 text-muted-foreground">
            <Camera className={cn(compact ? 'h-5 w-5' : 'h-6 w-6')} />
            <span className="text-[11px] font-medium">Ketuk untuk pilih</span>
          </div>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={onPick}
        />
      </button>
      {/* Clamp + reserve 2 lines so cell bottoms align across columns. */}
      <p
        className={cn(
          'line-clamp-2 text-muted-foreground',
          compact ? 'min-h-[1.75rem] text-[10px] leading-tight' : 'min-h-[2rem] text-[11px] leading-snug',
        )}
      >
        {hint}
      </p>
      {state.error && <p className="text-xs text-destructive">{state.error}</p>}
    </div>
  );
}
