'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { ErrorState } from '@/components/shared/error-state';
import { Skeleton } from '@/components/ui/skeleton';
import { getApiErrorMessage, getApiErrorRequestId } from '@/lib/api-client';
import { useAuth } from './auth-context';

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { status, error, refreshUser } = useAuth();

  React.useEffect(() => {
    if (status === 'unauthenticated') {
      router.replace('/login');
    }
  }, [status, router]);

  if (status === 'loading') {
    return (
      <div className="min-h-screen bg-canvas p-8">
        <div className="mx-auto max-w-app space-y-6">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-36 w-full rounded-card" />
          <div className="grid gap-4 md:grid-cols-2">
            <Skeleton className="h-56 w-full rounded-card" />
            <Skeleton className="h-56 w-full rounded-card" />
          </div>
        </div>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas px-4">
        <div className="w-full max-w-md">
          <ErrorState
            title="Cannot reach the API server"
            message={getApiErrorMessage(error)}
            requestId={getApiErrorRequestId(error)}
            onRetry={() => void refreshUser()}
          />
        </div>
      </main>
    );
  }

  if (status === 'unauthenticated') {
    return null;
  }

  return <>{children}</>;
}
