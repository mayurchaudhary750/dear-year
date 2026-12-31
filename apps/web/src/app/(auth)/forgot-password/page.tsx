'use client';

import * as React from 'react';
import Link from 'next/link';
import { forgotPasswordSchema } from '@life-tracker/validation';
import { BrandMark } from '@/components/shared/brand-mark';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { authApi } from '@/features/auth/api';
import { getApiErrorMessage } from '@/lib/api-client';

export default function ForgotPasswordPage() {
  const [email, setEmail] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [sent, setSent] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = forgotPasswordSchema.safeParse({ email });
    if (!res.success) {
      setError(res.error.issues[0]?.message ?? 'Enter a valid email.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await authApi.forgotPassword(res.data.email);
      setSent(true);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-12">
      <Link href="/" className="mb-8">
        <BrandMark />
      </Link>
      <Card className="w-full max-w-[420px] p-6 sm:p-8">
        <h1 className="font-display text-3xl font-normal tracking-[-0.02em] text-ink">Reset password</h1>
        {sent ? (
          <div className="mt-4 space-y-4">
            <p className="text-sm leading-relaxed text-ink-secondary">
              If an account matches that email address, a password reset link has been queued.
            </p>
            <Button asChild variant="outline" className="w-full">
              <Link href="/login">Back to login</Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4" noValidate>
            <p className="text-sm text-ink-secondary">
              Enter your email to request a password reset link.
            </p>
            <div>
              <label htmlFor="fp-email" className="mb-1.5 block text-xs font-medium text-ink">
                Email
              </label>
              <Input
                id="fp-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
              {error && <p role="alert" className="mt-1 text-xs text-danger">{error}</p>}
            </div>
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? 'Sending...' : 'Send reset link'}
            </Button>
            <p className="text-center text-xs text-ink-secondary">
              <Link href="/login" className="text-accent hover:underline">
                Back to login
              </Link>
            </p>
          </form>
        )}
      </Card>
    </main>
  );
}
