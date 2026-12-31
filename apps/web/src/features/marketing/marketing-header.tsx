import Link from 'next/link';
import { BrandMark } from '@/components/shared/brand-mark';
import { Button } from '@/components/ui/button';

export function MarketingHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-border/80 bg-canvas/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-marketing items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" className="shrink-0">
          <BrandMark />
        </Link>
        <nav aria-label="Marketing navigation" className="hidden items-center gap-7 text-[13.5px] text-ink-secondary md:flex">
          <Link href="/features" className="transition-colors hover:text-ink">Features</Link>
          <Link href="/pricing" className="transition-colors hover:text-ink">Pricing</Link>
          <Link href="/#faq" className="transition-colors hover:text-ink">FAQ</Link>
        </nav>
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          <Button asChild variant="ghost" size="sm" className="px-2.5 sm:px-3">
            <Link href="/login">Log in</Link>
          </Button>
          <Button asChild size="pill" className="px-3.5 text-xs sm:px-4 sm:text-[13px]">
            <Link href="/signup">Start free</Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
