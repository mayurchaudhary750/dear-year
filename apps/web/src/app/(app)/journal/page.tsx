'use client';

import * as React from 'react';
import Link from 'next/link';
import { BookOpen, Plus, Search, Star } from 'lucide-react';
import { AppShell } from '@/components/layout/app-shell';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorState } from '@/components/shared/error-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/features/auth/auth-context';
import { journalApi, type JournalEntryDto } from '@/features/journal/api';
import { getApiErrorMessage, getApiErrorRequestId } from '@/lib/api-client';
import { formatShortDate } from '@/lib/utils';

export default function JournalPage() {
  const { user } = useAuth();
  const activeYear = user?.preferences?.activeTrackingYear ?? 2027;
  const [entries, setEntries] = React.useState<JournalEntryDto[]>([]);
  const [nextCursor, setNextCursor] = React.useState<string | null>(null);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);
  const [q, setQ] = React.useState('');
  const reqIdRef = React.useRef(0);

  const load = React.useCallback(async (query?: string) => {
    const reqId = ++reqIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await journalApi.list({ q: query });
      if (reqId !== reqIdRef.current) return;
      setEntries(res.data);
      setNextCursor(res.pageInfo.nextCursor);
    } catch (err) {
      if (reqId !== reqIdRef.current) return;
      setError(err);
    } finally {
      if (reqId === reqIdRef.current) setLoading(false);
    }
  }, []);

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await journalApi.list({ q: q || undefined, cursor: nextCursor });
      setEntries((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        return [...prev, ...res.data.filter((x) => !seen.has(x.id))];
      });
      setNextCursor(res.pageInfo.nextCursor);
    } catch (err) {
      setError(err);
    } finally {
      setLoadingMore(false);
    }
  };

  React.useEffect(() => {
    void load();
  }, [load]);

  return (
    <AppShell activeYear={activeYear}>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-[10.5px] font-medium uppercase tracking-[0.1em] text-ink-muted">Journal &amp; Memories</p>
            <h1 className="mt-1 font-display text-[32px] font-normal tracking-[-0.025em] text-ink sm:text-[38px]">Quiet Reflections</h1>
          </div>
          <Button asChild size="sm">
            <Link href="/journal/new"><Plus className="h-4 w-4" /> Write entry</Link>
          </Button>
        </div>

        <form onSubmit={(e) => { e.preventDefault(); void load(q); }} className="relative max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search entries..." className="h-9 pl-8 text-xs" />
        </form>

        {loading ? (
          <Skeleton className="h-56 rounded-card" />
        ) : error ? (
          <ErrorState title="Unable to load journal" message={getApiErrorMessage(error)} requestId={getApiErrorRequestId(error)} onRetry={() => void load(q)} />
        ) : entries.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No entries yet"
            description="Capture a moment or reflection to build your private annual archive."
            action={<Button asChild size="sm"><Link href="/journal/new">Write entry</Link></Button>}
          />
        ) : (
          <div className="space-y-3">
            {entries.map((e) => (
              <Link key={e.id} href={`/journal/${e.id}`} className="block">
                <Card className="p-5 hover:border-border-strong">
                  <div className="flex items-center justify-between text-xs text-ink-muted tabular-nums">
                    <span>{formatShortDate(e.entryDate)} · {e.wordCount} words</span>
                    <div className="flex items-center gap-1.5">
                      {e.isFavorite && <Star className="h-3.5 w-3.5 fill-accent text-accent" />}
                      <Badge variant="neutral">{e.entryType.toLowerCase()}</Badge>
                    </div>
                  </div>
                  <h2 className="mt-2 font-display text-xl font-normal text-ink">{e.title || 'Untitled entry'}</h2>
                  <p className="mt-1 line-clamp-2 text-sm text-ink-secondary">{e.bodyMarkdown}</p>
                </Card>
              </Link>
            ))}
            {nextCursor && (
              <div className="flex justify-center pt-2">
                <Button variant="outline" size="sm" disabled={loadingMore} onClick={() => void loadMore()}>
                  {loadingMore ? 'Loading…' : 'Load more entries'}
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
