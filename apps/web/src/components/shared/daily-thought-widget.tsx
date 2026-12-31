'use client';

import * as React from 'react';
import { Check, Copy, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { apiRequest, buildQuery } from '@/lib/api-client';
import { cn, formatShortDate } from '@/lib/utils';
import type { LocalDateString } from '@life-tracker/shared-types';

export interface DailyThoughtDto {
  date: LocalDateString;
  text: string;
  author: string;
  theme: string;
  source: 'curated' | 'live';
  index: number;
  totalCurated: number;
}

const FALLBACK_THOUGHT: DailyThoughtDto = {
  date: '2027-01-01',
  text: 'How we spend our days is, of course, how we spend our lives.',
  author: 'Annie Dillard',
  theme: 'Perspective',
  source: 'curated',
  index: 0,
  totalCurated: 60,
};

export function DailyThoughtWidget({
  date,
  variant = 'strip',
  className,
}: {
  date: LocalDateString;
  variant?: 'strip' | 'editorial';
  className?: string;
}) {
  const [thought, setThought] = React.useState<DailyThoughtDto | null>(null);
  const [offset, setOffset] = React.useState(0);
  const [loading, setLoading] = React.useState(true);
  const [cycling, setCycling] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const reqRef = React.useRef(0);

  const load = React.useCallback(async (targetDate: LocalDateString, nextOffset: number) => {
    const reqId = ++reqRef.current;
    if (nextOffset === 0) setLoading(true);
    else setCycling(true);
    try {
      const data = await apiRequest<DailyThoughtDto>(
        `/meta/daily-thought${buildQuery({ date: targetDate, offset: nextOffset })}`,
      );
      if (reqId !== reqRef.current) return;
      setThought(data);
    } catch {
      if (reqId !== reqRef.current) return;
      setThought({ ...FALLBACK_THOUGHT, date: targetDate });
    } finally {
      if (reqId === reqRef.current) {
        setLoading(false);
        setCycling(false);
      }
    }
  }, []);

  React.useEffect(() => {
    setOffset(0);
    void load(date, 0);
  }, [date, load]);

  const handleNext = () => {
    const next = offset + 1;
    setOffset(next);
    void load(date, next);
  };

  const handleCopy = async () => {
    if (!thought) return;
    const line = `“${thought.text}” — ${thought.author}`;
    if (!navigator.clipboard?.writeText) {
      toast.error('Clipboard unavailable.');
      return;
    }
    try {
      await navigator.clipboard.writeText(line);
      setCopied(true);
      toast.success('Copied daily thought.');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Could not copy automatically.');
    }
  };

  if (variant === 'editorial') {
    return (
      <div
        aria-live="polite"
        className={cn('mx-auto max-w-2xl px-2 text-center', className)}
      >
        <div className="flex items-center justify-center gap-3 font-mono text-[10.5px] font-medium uppercase tracking-[0.12em] text-ink-secondary">
          <span className="h-px w-8 bg-border-strong sm:w-12" aria-hidden="true" />
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            <span className="h-1.5 w-1.5 rounded-full bg-ribbon" aria-hidden="true" />
            Daily Thought · {formatShortDate(date)}
          </span>
          <span className="h-px w-8 bg-border-strong sm:w-12" aria-hidden="true" />
        </div>

        <span
          aria-hidden="true"
          style={{ color: 'rgba(176, 78, 50, 0.38)' }}
          className="mt-5 block select-none font-display text-[52px] leading-[0.45]"
        >
          &ldquo;
        </span>

        <blockquote className="mt-2 min-h-[56px] text-balance font-display text-[23px] font-normal italic leading-[1.36] tracking-[-0.015em] text-ink sm:text-[31px]">
          {loading ? (
            <span className="text-ink-muted">Loading today&rsquo;s reflection…</span>
          ) : (
            thought?.text
          )}
        </blockquote>

        <div className="mt-5 flex flex-col items-center gap-3 sm:mt-6 sm:flex-row sm:justify-center sm:gap-4">
          <div className="flex items-center gap-2">
            <cite className="not-italic font-mono text-[11px] font-medium uppercase tracking-[0.09em] text-accent">
              — {thought?.author ?? ''}
            </cite>
            {thought?.theme && (
              <span className="rounded-full border border-border bg-canvas px-2 py-0.5 font-mono text-[10px] font-medium text-ink-secondary">
                {thought.theme}
              </span>
            )}
          </div>

          <span className="hidden h-3.5 w-px bg-border-strong sm:inline-block" aria-hidden="true" />

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loading || cycling}
              aria-label="Show another daily thought"
              onClick={handleNext}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#D3CABB] bg-canvas px-3 text-[11.5px] font-medium text-ink-secondary transition-colors hover:border-accent hover:bg-surface hover:text-ink disabled:opacity-50"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', cycling && 'animate-spin')} />
              <span>Another</span>
            </button>
            <button
              type="button"
              disabled={!thought}
              aria-label="Copy daily thought"
              onClick={() => void handleCopy()}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#D3CABB] bg-canvas px-3 text-[11.5px] font-medium text-ink-secondary transition-colors hover:border-accent hover:bg-surface hover:text-ink disabled:opacity-50"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-accent" />
                  <span className="text-accent">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <section
      aria-label="Daily thought"
      aria-live="polite"
      className={cn(
        'relative overflow-hidden rounded-card border border-[#DDD5C7] bg-[#F2EDE3] px-5 py-4 ring-1 ring-inset ring-white/50 sm:px-6 sm:py-5',
        className,
      )}
    >
      <div className="min-w-0 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] font-medium uppercase tracking-[0.11em] text-ink-secondary">
            <span className="h-1.5 w-1.5 rounded-full bg-ribbon" aria-hidden="true" />
            <span>Daily Thought · {formatShortDate(date)}</span>
          </div>
          {thought?.theme && (
            <span className="rounded-full border border-[#D8CFC0] bg-surface px-2.5 py-0.5 font-mono text-[10px] font-medium text-ink-secondary">
              {thought.theme}
            </span>
          )}
        </div>

        {loading ? (
          <div className="h-6 w-64 max-w-full animate-pulse rounded bg-[#E1D9CB]" />
        ) : (
          <blockquote className="font-display text-[19px] font-normal italic leading-[1.4] tracking-[-0.01em] text-ink sm:text-[21px]">
            &ldquo;{thought?.text}&rdquo;
          </blockquote>
        )}

        <div className="flex items-center justify-between gap-3 pt-0.5">
          <cite className="min-w-0 truncate not-italic font-mono text-[10.5px] font-medium uppercase tracking-[0.09em] text-accent">
            — {thought?.author ?? ''}
          </cite>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              disabled={loading || cycling}
              aria-label="Show another daily thought"
              title="Another thought"
              onClick={handleNext}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#D3CABB] bg-surface text-ink-secondary transition-colors hover:border-accent hover:text-ink disabled:opacity-50"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', cycling && 'animate-spin')} />
            </button>
            <button
              type="button"
              disabled={!thought}
              aria-label="Copy daily thought"
              title="Copy thought"
              onClick={() => void handleCopy()}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#D3CABB] bg-surface text-ink-secondary transition-colors hover:border-accent hover:text-ink disabled:opacity-50"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-accent" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
