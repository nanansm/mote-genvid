'use client';

import { cn } from '@/lib/utils';

export function StepProgress({ current, total }: { current: number; total: number }) {
  return (
    <div className="flex items-center gap-1.5">
      {Array.from({ length: total }, (_, i) => i + 1).map((step) => (
        <span
          key={step}
          className={cn(
            'h-2 rounded-full transition-all',
            step < current && 'w-2 bg-primary',
            step === current && 'w-6 bg-primary',
            step > current && 'w-2 bg-muted',
          )}
        />
      ))}
    </div>
  );
}
