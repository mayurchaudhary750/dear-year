import Link from 'next/link';
import { BrandMark } from '@/components/shared/brand-mark';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-canvas px-6 text-center">
      <BrandMark className="mb-6" />
      <p className="font-mono text-xs uppercase tracking-[0.08em] text-ink-muted">404</p>
      <h1 className="mt-2 font-display text-3xl font-normal tracking-[-0.02em] text-ink">
        Page not found
      </h1>
      <p className="mt-2 max-w-sm text-sm text-ink-secondary">
        This page doesn&rsquo;t exist or the address has moved.
      </p>
      <div className="mt-6 flex items-center gap-3">
        <Button asChild size="sm">
          <Link href="/dashboard">Open Dashboard</Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link href="/">Back home</Link>
        </Button>
      </div>
    </main>
  );
}
