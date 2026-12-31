import { AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function ErrorState({
  title = 'Unable to load this section',
  message = 'Something interrupted loading. Please try again in a moment.',
  requestId,
  onRetry,
}: {
  title?: string;
  message?: string;
  requestId?: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-card border border-danger/20 bg-danger-soft px-6 py-8 text-center"
    >
      <AlertCircle className="mb-2 h-5 w-5 text-danger" strokeWidth={1.7} />
      <h4 className="text-sm font-semibold text-danger-soft-ink">{title}</h4>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-danger-soft-ink/90">{message}</p>
      {requestId && (
        <p className="mt-2 font-mono text-[11px] text-danger-soft-ink">Ref: {requestId}</p>
      )}
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry} className="mt-4">
          Try again
        </Button>
      )}
    </div>
  );
}
