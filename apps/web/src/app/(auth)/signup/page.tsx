'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';
import { signupSchema } from '@life-tracker/validation';
import { BrandMark } from '@/components/shared/brand-mark';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { authApi } from '@/features/auth/api';
import { useAuth } from '@/features/auth/auth-context';
import { getApiErrorMessage } from '@/lib/api-client';

export default function SignupPage() {
  const router = useRouter();
  const { refreshUser } = useAuth();
  const [displayName, setDisplayName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const res = signupSchema.safeParse({ displayName, email, password, confirmPassword });
    if (!res.success) {
      const next: Record<string, string> = {};
      res.error.issues.forEach((i) => {
        next[String(i.path[0] ?? 'form')] = i.message;
      });
      setErrors(next);
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      await authApi.register({
        displayName: res.data.displayName,
        email: res.data.email,
        password: res.data.password,
      });
      await refreshUser();
      toast.success('Account created. Let’s configure your year.');
      router.replace('/onboarding');
    } catch (err) {
      setFormError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-12">
      <Link href="/" className="mb-8">
        <BrandMark />
      </Link>

      <Card className="w-full max-w-[420px] p-6 sm:p-8 shadow-sheet">
        <h1 className="font-display text-3xl font-normal tracking-[-0.02em] text-ink">Create your account</h1>
        <p className="mt-1 text-sm text-ink-secondary">Private by default. Set your timezone next.</p>

        {formError && (
          <div role="alert" className="mt-4 rounded-control border border-danger/20 bg-danger-soft px-3 py-2 text-xs text-danger-soft-ink">
            {formError}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-5 space-y-4">
          <div>
            <label htmlFor="signup-name" className="mb-1.5 block text-xs font-medium text-ink">
              Name
            </label>
            <Input
              id="signup-name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Maya"
              aria-invalid={Boolean(errors.displayName)}
            />
            {errors.displayName && <p className="mt-1 text-xs text-danger">{errors.displayName}</p>}
          </div>

          <div>
            <label htmlFor="signup-email" className="mb-1.5 block text-xs font-medium text-ink">
              Email
            </label>
            <Input
              id="signup-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              aria-invalid={Boolean(errors.email)}
            />
            {errors.email && <p className="mt-1 text-xs text-danger">{errors.email}</p>}
          </div>

          <div>
            <label htmlFor="signup-password" className="mb-1.5 block text-xs font-medium text-ink">
              Password <span className="font-normal text-ink-muted">(min 10 chars)</span>
            </label>
            <div className="relative">
              <Input
                id="signup-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 10 characters"
                className="pr-10"
                aria-invalid={Boolean(errors.password)}
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((s) => !s)}
                className="absolute right-1.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-ink-muted hover:text-ink"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {errors.password && <p className="mt-1 text-xs text-danger">{errors.password}</p>}
          </div>

          <div>
            <label htmlFor="signup-confirm" className="mb-1.5 block text-xs font-medium text-ink">
              Confirm password
            </label>
            <Input
              id="signup-confirm"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repeat password"
              aria-invalid={Boolean(errors.confirmPassword)}
            />
            {errors.confirmPassword && (
              <p className="mt-1 text-xs text-danger">{errors.confirmPassword}</p>
            )}
          </div>

          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? 'Creating account...' : 'Create account'}
          </Button>
        </form>

        <p className="mt-6 text-center text-xs text-ink-secondary">
          Already have an account?{' '}
          <Link href="/login" className="font-medium text-accent hover:underline">
            Log in
          </Link>
        </p>
      </Card>
    </main>
  );
}
