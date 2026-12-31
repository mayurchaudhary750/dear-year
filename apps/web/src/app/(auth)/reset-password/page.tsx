'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { resetPasswordSchema } from '@life-tracker/validation';
import { BrandMark } from '@/components/shared/brand-mark';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { authApi } from '@/features/auth/api';
import { getApiErrorMessage } from '@/lib/api-client';

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const initialToken = (searchParams.get('token') ?? '').trim();
  const [token, setToken] = React.useState(initialToken);
  const [showTokenInput, setShowTokenInput] = React.useState(!initialToken);
  const [newPassword, setNewPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    const parsed = resetPasswordSchema.safeParse({ token: token.trim(), newPassword });
    if (!parsed.success) {
      setShowTokenInput(true);
      setError(parsed.error.issues[0]?.message ?? 'Check your reset token and password.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await authApi.resetPassword(parsed.data.token, parsed.data.newPassword);
      setDone(true);
    } catch (err) {
      setShowTokenInput(true);
      setError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <div className="mt-4 space-y-4">
        <p className="text-sm leading-relaxed text-ink-secondary">
          Your password has been updated and all prior sessions have been signed out.
        </p>
        <Button asChild className="w-full">
          <Link href="/login">Sign in with new password</Link>
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4" noValidate>
      <p className="text-sm text-ink-secondary">Choose a new password (at least 10 characters).</p>
      {showTokenInput && (
        <div>
          <label htmlFor="rp-token" className="mb-1.5 block text-xs font-medium text-ink">
            Reset token
          </label>
          <Input
            id="rp-token"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Paste reset token"
            autoComplete="off"
          />
        </div>
      )}
      <div>
        <label htmlFor="rp-new" className="mb-1.5 block text-xs font-medium text-ink">
          New password
        </label>
        <Input
          id="rp-new"
          type="password"
          autoComplete="new-password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          placeholder="Minimum 10 characters"
        />
      </div>
      <div>
        <label htmlFor="rp-confirm" className="mb-1.5 block text-xs font-medium text-ink">
          Confirm new password
        </label>
        <Input
          id="rp-confirm"
          type="password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          placeholder="Re-enter password"
        />
      </div>
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={submitting}>
        {submitting ? 'Updating...' : 'Update password'}
      </Button>
      <p className="text-center text-xs text-ink-secondary">
        <Link href="/login" className="text-accent hover:underline">
          Back to login
        </Link>
      </p>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-12">
      <Link href="/" className="mb-8">
        <BrandMark />
      </Link>
      <Card className="w-full max-w-[420px] p-6 sm:p-8">
        <h1 className="font-display text-3xl font-normal tracking-[-0.02em] text-ink">Set new password</h1>
        <React.Suspense fallback={<p className="mt-4 text-xs text-ink-muted">Loading...</p>}>
          <ResetPasswordForm />
        </React.Suspense>
      </Card>
    </main>
  );
}
