'use client';

import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/shared/error-state';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-6">
      <div className="w-full max-w-md space-y-4">
        <ErrorState
          title="Something went wrong"
          message="An unexpected error interrupted this page. Your local data hasn't been touched."
          requestId={error.digest}
          onRetry={reset}
        />
        <div className="flex justify-center">
          <Button variant="ghost" size="sm" onClick={() => (window.location.href = '/')}>
            Return home
          </Button>
        </div>
      </div>
    </main>
  );
}
