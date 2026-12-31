import { Info } from 'lucide-react';
import { cn } from '@/lib/utils';

export function SamplePreviewBanner({
  message = 'Sample preview data. Sign up to track your own year, habits, goals, and finances.',
  className,
}: {
  message?: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      className={cn(
        'flex items-center gap-2 rounded-control border border-border bg-info-soft px-3 py-2 text-xs text-info-soft-ink',
        className,
      )}
    >
      <Info className="h-3.5 w-3.5 shrink-0" strokeWidth={1.8} />
      <span>{message}</span>
    </div>
  );
}
