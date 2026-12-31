'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { BrandMark } from '@/components/shared/brand-mark';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { apiRequest, getApiErrorMessage } from '@/lib/api-client';

// Deduplicates single-use token verification across React Strict Mode double-mounts.
const inflightVerifications = new Map<string, Promise<unknown>>();

function confirmVerificationToken(token: string): Promise<unknown> {
  const existing = inflightVerifications.get(token);
  if (existing) return existing;
  const promise = apiRequest('/auth/verify-email/confirm', {
    method: 'POST',
    body: { token },
    skipRefresh: true,
  });
  inflightVerifications.set(token, promise);
  return promise;
}

function VerifyEmailInner() {
  const searchParams = useSearchParams();
  const token = (searchParams.get('token') ?? '').trim();
  const [status, setStatus] = React.useState<'verifying' | 'ok' | 'error'>(token ? 'verifying' : 'error');
  const [message, setMessage] = React.useState<string>(token ? '' : 'Verification token is missing.');

  React.useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('Verification token is missing.');
      return;
    }
    let active = true;
    setStatus('verifying');
    setMessage('');
    confirmVerificationToken(token)
      .then(() => {
        if (active) setStatus('ok');
      })
      .catch((err) => {
        if (active) {
          setStatus('error');
          setMessage(getApiErrorMessage(err));
        }
      });
    return () => {
      active = false;
    };
  }, [token]);

  if (status === 'verifying') {
    return <p className="mt-4 text-sm text-ink-secondary">Verifying your email address...</p>;
  }
  if (status === 'ok') {
    return (
      <div className="mt-4 space-y-4">
        <p className="text-sm text-ink-secondary">Your email address is verified. Thank you!</p>
        <Button asChild className="w-full">
          <Link href="/dashboard">Continue to dashboard</Link>
        </Button>
      </div>
    );
  }
  return (
    <div className="mt-4 space-y-4">
      <p role="alert" className="text-sm text-danger">{message || 'Verification failed.'}</p>
      <Button asChild variant="outline" className="w-full">
        <Link href="/login">Back to login</Link>
      </Button>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-12">
      <Link href="/" className="mb-8">
        <BrandMark />
      </Link>
      <Card className="w-full max-w-[420px] p-6 sm:p-8">
        <h1 className="font-display text-3xl font-normal tracking-[-0.02em] text-ink">Email verification</h1>
        <React.Suspense fallback={<p className="mt-4 text-xs text-ink-muted">Loading...</p>}>
          <VerifyEmailInner />
        </React.Suspense>
      </Card>
    </main>
  );
}
