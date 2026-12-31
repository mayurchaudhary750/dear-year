import Link from 'next/link';
import { Check } from 'lucide-react';
import { MarketingHeader } from '@/features/marketing/marketing-header';
import { SamplePreviewBanner } from '@/components/shared/sample-preview-banner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <MarketingHeader />
      <main className="mx-auto max-w-marketing px-4 py-14 sm:px-6 sm:py-20">
        <div className="max-w-2xl border-b border-border pb-10">
          <h1 className="font-display text-4xl font-normal tracking-[-0.025em] text-ink sm:text-5xl">
            Pricing
          </h1>
          <p className="mt-4 text-base text-ink-secondary">
            Core is free during beta. No ads, no selling user logs, and JSON/CSV exports are available on every account.
          </p>
        </div>

        <SamplePreviewBanner
          message="Launch-beta placeholder plans: billing integration is deferred post-V1 so Core remains free during initial launch."
          className="mt-8 max-w-2xl"
        />

        <div className="mt-8 grid max-w-4xl gap-6 md:grid-cols-2">
          <Card className="flex flex-col justify-between p-8">
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-ink">Core</h2>
                <Badge variant="neutral">Current Beta</Badge>
              </div>
              <p className="mt-4 flex items-baseline gap-1">
                <span className="font-display text-5xl font-normal tracking-[-0.03em] text-ink tabular-nums">$0</span>
                <span className="text-sm text-ink-muted">/ free baseline</span>
              </p>
              <p className="mt-2 text-sm text-ink-secondary">
                All core tracking modules with no artificial item limits.
              </p>
              <ul className="mt-6 space-y-3 text-sm text-ink-secondary">
                {[
                  'Multi-year tracking (2027, 2028 leap year & beyond)',
                  'Annual calendar heatmap & daily detail view',
                  'Habits, goals, journal, mood, fitness, finance & learning',
                  'Countdowns & module toggles',
                  'Analytics & Year-End Wrapped',
                  'JSON & CSV archive exports',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" strokeWidth={2} />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
            <Button asChild className="mt-8 w-full">
              <Link href="/signup">Start free</Link>
            </Button>
          </Card>

          <Card className="flex flex-col justify-between border-[#CFC6B8] p-8">
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-ink">Plus</h2>
                <Badge variant="accent">Planned Post-V1</Badge>
              </div>
              <p className="mt-4 flex items-baseline gap-1">
                <span className="font-display text-5xl font-normal tracking-[-0.03em] text-ink tabular-nums">TBD</span>
                <span className="text-sm text-ink-muted">/ annual plan</span>
              </p>
              <p className="mt-2 text-sm text-ink-secondary">
                Optional extras for larger photo archives and reminders.
              </p>
              <ul className="mt-6 space-y-3 text-sm text-ink-secondary">
                {[
                  'Everything in Core',
                  'Expanded private photo storage',
                  'Batch share-card archive exports',
                  'Scheduled email & web-push reminders',
                  'Finance CSV bank import & recurring templates',
                  'Priority export jobs & dark theme',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" strokeWidth={2} />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
            <Button asChild variant="outline" className="mt-8 w-full">
              <Link href="/onboarding">Preview Core first</Link>
            </Button>
          </Card>
        </div>
      </main>
    </div>
  );
}
