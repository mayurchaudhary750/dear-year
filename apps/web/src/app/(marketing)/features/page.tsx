import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { MarketingHeader } from '@/features/marketing/marketing-header';
import { Button } from '@/components/ui/button';

const SECTIONS = [
  {
    title: 'Time and consistency',
    items: [
      { title: '365 / 366-Day Calendar', body: 'Switch between an annual heatmap and a 12-month grid. Leap years like 2028 include Feb 29 automatically, and local dates never shift across timezones.' },
      { title: 'Habits & Versioned Schedules', body: 'Daily, weekday, X-times/week, and interval cadences. Editing a schedule creates an effective-dated version so past completion rates stay accurate.' },
      { title: 'Goals & Milestones', body: 'Annual, quarterly, or multi-year goals measured by weighted milestones, numeric targets (up or down), or manual progress percentages.' },
      { title: 'Countdowns & Recurring Events', body: 'Track exams, trips, launches, and anniversaries with count-up/count-down math and explicit Feb 29 recurrence handling.' },
    ],
  },
  {
    title: 'Daily life modules',
    items: [
      { title: 'Journal & Private Memories', body: 'Markdown writing, tags, favorite memories, On This Day lookbacks, and EXIF-stripped photo attachments served via signed URLs.' },
      { title: 'Mood & Emotional Patterns', body: '1–5 mood, energy, and stress check-ins with context tags plotted cleanly without clinical claims.' },
      { title: 'Fitness & Body Metrics', body: 'Log workouts, duration, distance, and rolling 7-day body-weight trends with metric/imperial display conversion.' },
      { title: 'Personal Finance', body: 'Integer minor-unit accounting avoids floating-point drift. Supports INR and multi-currency accounts; paired transfers are excluded from income and expenses.' },
      { title: 'Learning Tracker', body: 'Track books, courses, articles, and study sessions where logging progress updates parent items atomically.' },
    ],
  },
  {
    title: 'Reports, sharing, and data ownership',
    items: [
      { title: 'Analytics with Sample Sizes', body: 'Every trend chart displays its sample size and notes observational comparisons clearly instead of padding empty weeks.' },
      { title: 'Year-End Wrapped', body: 'A year-in-review summary that works even when you only logged a few weeks. Finance metrics stay opt-in and off by default.' },
      { title: 'Share Cards', body: 'Seven templates in 1080×1920 Story and 1080×1080 Square PNG formats. Public share links serve redacted, revocable snapshots only.' },
      { title: 'Complete Data Exports', body: 'Download JSON archives, CSV bundles, or media ZIPs anytime. Account deletion revokes sessions and deletes stored files.' },
      { title: 'Security & Privacy', body: 'Argon2id passwords, HttpOnly rotating sessions, CSRF protection, and per-user ownership checks on every endpoint.' },
    ],
  },
];

export default function FeaturesPage() {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <MarketingHeader />
      <main className="mx-auto max-w-marketing px-4 py-14 sm:px-6 sm:py-20">
        <div className="max-w-2xl border-b border-border pb-10">
          <h1 className="font-display text-4xl font-normal tracking-[-0.025em] text-ink sm:text-5xl">
            14 modules, toggled per user.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-ink-secondary">
            Start with Habits, Calendar, Goals, and Journal. Turn on Finance, Wellness, or Learning in Settings whenever you need them.
          </p>
        </div>

        <div className="mt-14 space-y-16">
          {SECTIONS.map((sec) => (
            <section key={sec.title} className="grid gap-8 md:grid-cols-12">
              <div className="md:col-span-4">
                <h2 className="font-display text-2xl font-normal tracking-[-0.02em] text-ink sm:text-3xl">
                  {sec.title}
                </h2>
              </div>
              <div className="divide-y divide-border border-y border-border md:col-span-8">
                {sec.items.map((item) => (
                  <div key={item.title} className="py-5">
                    <h3 className="text-[15px] font-semibold text-ink">{item.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">{item.body}</p>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>

        <div className="mt-16 flex flex-col items-start justify-between gap-4 border-t border-border pt-10 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-display text-2xl font-normal text-ink">Ready to set up your year?</h3>
            <p className="mt-1 text-sm text-ink-secondary">Create an account and pick your timezone in under a minute.</p>
          </div>
          <div className="flex gap-2.5">
            <Button asChild variant="outline">
              <Link href="/login">Sign in</Link>
            </Button>
            <Button asChild>
              <Link href="/signup">
                Get started
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
}
