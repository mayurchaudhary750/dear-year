import Link from 'next/link';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { getTodayInTimezone } from '@life-tracker/shared-types';
import { BrandMark } from '@/components/shared/brand-mark';
import { DailyThoughtWidget } from '@/components/shared/daily-thought-widget';
import { Button } from '@/components/ui/button';
import { LandingPreview } from '@/features/marketing/landing-preview';

const CORE_ROWS = [
  {
    name: 'Daily habits',
    detail: 'Daily, weekday, or X-times/week schedules',
    body: 'Check off habits in one tap. Pause for travel or skip a day without resetting your streak count, and edit start dates when plans change.',
  },
  {
    name: '365 / 366-day calendar',
    detail: 'Anchored to your IANA timezone',
    body: 'Switch between an annual activity grid and a full 12-month view. Leap years like 2028 include Feb 29 automatically, and travel never shifts a logged date.',
  },
  {
    name: 'Goals and milestones',
    detail: 'Manual %, milestones, or numeric targets',
    body: 'Track annual or quarterly targets alongside daily habits. Update milestones inline or edit a goal directly from its card.',
  },
  {
    name: 'Journal and memories',
    detail: 'Markdown, tags, EXIF-stripped photos',
    body: 'Write short daily notes or longer entries with photo attachments served over signed links. Nothing is public unless you explicitly create a share link.',
  },
];

const OPTIONAL_TOOLS = [
  { name: 'Personal Finance', note: 'INR and multi-currency integer minor-unit ledger, paired transfers excluded from income/expense totals.' },
  { name: 'Wellness', note: 'Mood check-ins, workouts, duration, and body-weight logs with rolling 7-day averages.' },
  { name: 'Learning', note: 'Books, courses, and articles with atomic session progress updates.' },
  { name: 'Countdowns', note: 'Upcoming exams, trips, and repeating annual dates with Feb 29 handling.' },
  { name: 'Analytics & Wrapped', note: 'Monthly and weekday charts that print sample sizes instead of guessing on sparse data.' },
  { name: 'Share Cards', note: '1080×1920 Story and 1080×1080 Square PNG templates; finance and weight stay hidden by default.' },
];

const USES = [
  {
    who: 'Working professionals',
    what: 'Keep quarterly goals, workweek habits, and monthly INR budgets in one browser tab instead of four separate apps.',
  },
  {
    who: 'Students',
    what: 'Pair exam countdowns with daily study logs, reading progress, and a clear record of how the semester went.',
  },
  {
    who: 'Writers and builders',
    what: 'Log daily sessions, keep private drafts and trip photos, and export a full JSON or CSV backup anytime.',
  },
];

const FAQS = [
  {
    q: 'Is it locked to 2027?',
    a: 'No. 2027 is the default year, and you can add, switch between, or archive other years including leap years like 2028 (366 days). Your selected year stays synced across tabs.',
  },
  {
    q: 'Do I have to use finance, fitness, and learning?',
    a: 'No. The sidebar opens with five links: Today, Year, Habits, Goals, and Journal. Optional modules stay folded under More tools until you toggle them on in Settings.',
  },
  {
    q: 'What happens when I skip a day or start late?',
    a: 'Skipped and paused days are recorded as skipped or paused instead of failures. If you created a habit for January 1 and want to begin earlier, you can edit its start date directly.',
  },
  {
    q: 'How is my data stored and exported?',
    a: 'Accounts use Argon2id password hashing, HttpOnly rotating sessions, and CSRF protection. You can download JSON archives, CSV bundles, or delete your account and stored media from Settings.',
  },
];

export default function LandingPage() {
  const todayUtc = getTodayInTimezone('UTC');

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Minimal Top Bar */}
      <header className="sticky top-0 z-30 border-b border-border bg-canvas/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-marketing items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/" className="shrink-0">
            <BrandMark />
          </Link>
          <nav
            aria-label="Marketing navigation"
            className="hidden items-center gap-7 text-[13.5px] text-ink-secondary md:flex"
          >
            <Link href="/features" className="transition-colors hover:text-ink">
              Features
            </Link>
            <Link href="/pricing" className="transition-colors hover:text-ink">
              Pricing
            </Link>
            <a href="#faq" className="transition-colors hover:text-ink">
              FAQ
            </a>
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

      <main>
        {/* Left-Aligned Asymmetric Masthead Hero */}
        <section className="mx-auto max-w-marketing px-4 pb-10 pt-12 sm:px-6 sm:pb-12 sm:pt-16">
          <div className="grid gap-8 border-b border-border pb-10 md:grid-cols-12 md:items-end md:pb-12">
            <div className="md:col-span-7">
              <h1 className="font-display text-[40px] font-normal leading-[1.06] tracking-[-0.025em] text-ink sm:text-[58px] lg:text-[66px]">
                One year on paper, built for the browser.
              </h1>
            </div>
            <div className="space-y-5 md:col-span-5 md:pb-1">
              <p className="text-[15.5px] leading-relaxed text-ink-secondary">
                Track daily habits, a 365-day calendar, annual goals, and private journal notes. Add INR finance, workouts, or reading logs later if you want them.
              </p>
              <div className="flex flex-wrap items-center gap-4">
                <Button asChild size="lg">
                  <Link href="/signup">
                    Create free account
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <Link
                  href="/login"
                  className="text-sm font-medium text-ink underline decoration-border-strong underline-offset-4 transition-colors hover:decoration-accent"
                >
                  Sign in
                </Link>
              </div>
              <p className="font-mono text-[11px] text-ink-muted">
                Free during beta · Private by default · JSON &amp; CSV export
              </p>
            </div>
          </div>
        </section>

        {/* Flat Real-Window Product Preview */}
        <section className="mx-auto max-w-marketing px-4 pb-16 sm:px-6 sm:pb-20">
          <LandingPreview />
        </section>

        {/* Core Capabilities as Editorial Ledger Rows */}
        <section className="border-t border-border bg-surface py-16 sm:py-20">
          <div className="mx-auto max-w-marketing px-4 sm:px-6">
            <div className="mb-10 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <h2 className="max-w-lg font-display text-3xl font-normal tracking-[-0.02em] text-ink sm:text-4xl">
                What opens every morning.
              </h2>
              <Link
                href="/features"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline"
              >
                All 14 modules <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="divide-y divide-border border-y border-border">
              {CORE_ROWS.map((row) => (
                <div
                  key={row.name}
                  className="grid gap-3 py-6 md:grid-cols-12 md:items-baseline md:gap-8 md:py-7"
                >
                  <div className="md:col-span-4">
                    <h3 className="font-display text-[22px] font-normal tracking-[-0.015em] text-ink">
                      {row.name}
                    </h3>
                    <p className="mt-1 font-mono text-[11px] text-ink-muted">{row.detail}</p>
                  </div>
                  <p className="max-w-xl text-[15px] leading-relaxed text-ink-secondary md:col-span-8">
                    {row.body}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-12 grid gap-6 md:grid-cols-12">
              <div className="md:col-span-4">
                <h3 className="text-sm font-semibold text-ink">Optional modules under More tools</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                  Enable only what fits your year. Disabled modules stay out of the sidebar and dashboard.
                </p>
              </div>
              <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2 md:col-span-8">
                {OPTIONAL_TOOLS.map((tool) => (
                  <div key={tool.name}>
                    <dt className="text-sm font-medium text-ink">{tool.name}</dt>
                    <dd className="mt-1 text-xs leading-relaxed text-ink-secondary">{tool.note}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </section>

        {/* Live Daily Thought Band */}
        <section className="border-t border-border bg-canvas px-4 py-14 sm:px-6 sm:py-16">
          <DailyThoughtWidget date={todayUtc} variant="editorial" />
        </section>

        {/* Asymmetric Who Uses It Section */}
        <section className="border-t border-border bg-surface py-16 sm:py-20">
          <div className="mx-auto grid max-w-marketing gap-10 px-4 sm:px-6 md:grid-cols-12 md:gap-12">
            <div className="md:col-span-5">
              <h2 className="font-display text-3xl font-normal leading-tight tracking-[-0.02em] text-ink sm:text-4xl">
                Built for people who keep track of real days.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
                No leaderboards, streak anxiety, or social feed. Your account starts blank and records only what you log.
              </p>
            </div>
            <div className="divide-y divide-border border-y border-border md:col-span-7">
              {USES.map((u) => (
                <div key={u.who} className="py-5">
                  <h3 className="text-sm font-semibold text-ink">{u.who}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">{u.what}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="border-t border-border bg-canvas px-4 py-16 sm:px-6 sm:py-20">
          <div className="mx-auto grid max-w-marketing gap-10 md:grid-cols-12 md:gap-12">
            <div className="md:col-span-4">
              <h2 className="font-display text-3xl font-normal tracking-[-0.02em] text-ink sm:text-4xl">
                Questions
              </h2>
              <p className="mt-2 text-sm text-ink-secondary">
                Plain answers on years, modules, and privacy.
              </p>
            </div>
            <div className="divide-y divide-border border-y border-border md:col-span-8">
              {FAQS.map((item) => (
                <details key={item.q} className="group py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[16px] font-medium text-ink">
                    <span>{item.q}</span>
                    <ChevronDown
                      className="h-4 w-4 shrink-0 text-ink-muted transition-transform duration-200 group-open:rotate-180"
                      strokeWidth={1.7}
                    />
                  </summary>
                  <p className="mt-3 pr-6 text-sm leading-relaxed text-ink-secondary">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Asymmetric Forest Closing Band */}
        <section className="bg-forest px-4 py-16 text-forest-ink sm:px-6 sm:py-20">
          <div className="mx-auto flex max-w-marketing flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div className="max-w-xl space-y-3">
              <h2 className="font-display text-3xl font-normal leading-tight tracking-[-0.02em] text-forest-ink sm:text-5xl">
                Start your 2027 record.
              </h2>
              <p className="text-sm leading-relaxed text-forest-muted sm:text-[15px]">
                Set your timezone, pick the modules you actually want, and export everything whenever you leave.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button
                asChild
                size="lg"
                className="bg-canvas text-ink hover:bg-surface"
              >
                <Link href="/signup">
                  Create free account
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                size="lg"
                className="border-forest-rule bg-transparent text-forest-ink hover:bg-white/10 hover:text-forest-ink"
              >
                <Link href="/pricing">Pricing</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-canvas py-10">
        <div className="mx-auto flex max-w-marketing flex-col items-center justify-between gap-4 px-4 text-xs text-ink-muted sm:flex-row sm:px-6">
          <BrandMark />
          <p className="font-mono text-[10.5px]">Make every day count.</p>
          <div className="flex items-center gap-5">
            <Link href="/features" className="transition-colors hover:text-ink">
              Features
            </Link>
            <Link href="/pricing" className="transition-colors hover:text-ink">
              Pricing
            </Link>
            <Link href="/login" className="transition-colors hover:text-ink">
              Sign in
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
