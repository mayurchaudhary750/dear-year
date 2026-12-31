'use client';

import * as React from 'react';
import Link from 'next/link';
import { GraduationCap, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { getTodayInTimezone } from '@life-tracker/shared-types';
import { AppShell } from '@/components/layout/app-shell';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorState } from '@/components/shared/error-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/features/auth/auth-context';
import { learningApi, type LearningItemDto } from '@/features/learning/api';
import { getApiErrorMessage, getApiErrorRequestId } from '@/lib/api-client';

export default function LearningPage() {
  const { user } = useAuth();
  const todayLocal = getTodayInTimezone(user?.preferences?.timezone ?? 'UTC');
  const activeYear = user?.preferences?.activeTrackingYear ?? 2027;
  const [items, setItems] = React.useState<LearningItemDto[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);
  const [open, setOpen] = React.useState(false);
  const [title, setTitle] = React.useState('');
  const [authorOrSource, setAuthorOrSource] = React.useState('');
  const [itemType, setItemType] = React.useState<'BOOK' | 'COURSE' | 'ARTICLE' | 'VIDEO' | 'PODCAST' | 'PROJECT' | 'PAPER' | 'OTHER'>('BOOK');
  const [progressUnit, setProgressUnit] = React.useState<'PAGES' | 'LESSONS' | 'CHAPTERS' | 'MINUTES' | 'PERCENT' | 'NONE'>('PAGES');
  const [progressTotal, setProgressTotal] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  const [sessionItem, setSessionItem] = React.useState<LearningItemDto | null>(null);
  const [sessionDuration, setSessionDuration] = React.useState('30');
  const [sessionDelta, setSessionDelta] = React.useState('');
  const [sessionTopic, setSessionTopic] = React.useState('');
  const [savingSession, setSavingSession] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems(await learningApi.listItems());
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const openSessionModal = (item: LearningItemDto) => {
    setSessionItem(item);
    setSessionTopic(item.title);
    setSessionDuration('30');
    if (item.progressUnit === 'PAGES') setSessionDelta('20');
    else if (item.progressUnit === 'MINUTES') setSessionDelta('30');
    else if (item.progressUnit === 'NONE') setSessionDelta('');
    else setSessionDelta('1');
  };

  const handleLogSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionItem || savingSession) return;
    const duration = Number(sessionDuration);
    if (!Number.isInteger(duration) || duration <= 0) {
      toast.error('Enter a positive duration in minutes.');
      return;
    }
    const delta =
      sessionItem.progressUnit === 'NONE' || sessionDelta.trim() === ''
        ? null
        : Number(sessionDelta);
    if (delta !== null && (!Number.isInteger(delta) || delta < 0)) {
      toast.error('Progress delta must be a whole number.');
      return;
    }
    setSavingSession(true);
    try {
      await learningApi.logSession({
        learningItemId: sessionItem.id,
        sessionDate: todayLocal,
        topic: sessionTopic.trim() || sessionItem.title,
        durationMinutes: duration,
        progressDelta: delta,
      });
      setSessionItem(null);
      toast.success('Session logged.');
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSavingSession(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await learningApi.createItem({
        itemType,
        title: title.trim(),
        authorOrSource: authorOrSource.trim() || null,
        progressUnit,
        progressTotal: progressTotal ? Number(progressTotal) : null,
      });
      setTitle('');
      setAuthorOrSource('');
      setProgressTotal('');
      setOpen(false);
      toast.success('Learning item added.');
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell activeYear={activeYear}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.06em] text-ink-muted">Learning</p>
            <h1 className="mt-1 font-display text-[32px] font-normal tracking-[-0.025em] text-ink sm:text-[38px]">Books, Courses &amp; Study</h1>
          </div>
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" /> Add item
          </Button>
        </div>

        {loading ? (
          <Skeleton className="h-56 rounded-card" />
        ) : error ? (
          <ErrorState title="Unable to load learning items" message={getApiErrorMessage(error)} requestId={getApiErrorRequestId(error)} onRetry={() => void load()} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={GraduationCap}
            title="No learning items yet"
            description="Add books, courses, or projects to track your study hours across the year."
            action={<Button size="sm" onClick={() => setOpen(true)}>Add item</Button>}
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {items.map((item) => {
              const pct = item.progressTotal ? Math.min(100, Math.round((item.progressCurrent / item.progressTotal) * 100)) : 0;
              return (
                <Card key={item.id} className="p-5 space-y-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <Badge variant="neutral">{item.itemType.toLowerCase()}</Badge>
                      <Link href={`/learning/${item.id}`} className="mt-2 block text-base font-semibold text-ink hover:text-accent">{item.title}</Link>
                      {item.authorOrSource && <p className="text-xs text-ink-muted">{item.authorOrSource}</p>}
                    </div>
                    <span className="text-sm font-semibold text-accent tabular-nums">{pct}%</span>
                  </div>
                  <Progress value={pct} aria-label={`${item.title} progress`} className="h-1.5" />
                  <div className="flex items-center justify-between text-xs text-ink-secondary">
                    <span className="tabular-nums">
                      {item.progressUnit === 'NONE'
                        ? item.status.toLowerCase().replace('_', ' ')
                        : `${item.progressCurrent}${item.progressTotal ? ` / ${item.progressTotal}` : ''} ${item.progressUnit.toLowerCase()}`}
                    </span>
                    {item.status !== 'COMPLETED' && (
                      <Button variant="outline" size="sm" onClick={() => openSessionModal(item)}>+ Log session</Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>New learning item</DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
            <div>
              <label htmlFor="lr-title" className="mb-1.5 block text-xs font-medium text-ink">Title</label>
              <Input id="lr-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g., Designing Data-Intensive Applications" required maxLength={160} />
            </div>
            <div>
              <label htmlFor="lr-author" className="mb-1.5 block text-xs font-medium text-ink">Author or source</label>
              <Input id="lr-author" value={authorOrSource} onChange={(e) => setAuthorOrSource(e.target.value)} placeholder="Optional" maxLength={120} />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="lr-type" className="mb-1.5 block text-xs font-medium text-ink">Type</label>
                <select id="lr-type" value={itemType} onChange={(e) => setItemType(e.target.value as typeof itemType)} className="flex h-10 w-full rounded-control border border-border bg-surface px-2.5 text-sm text-ink">
                  <option value="BOOK">Book</option>
                  <option value="COURSE">Course</option>
                  <option value="PROJECT">Project</option>
                  <option value="ARTICLE">Article</option>
                  <option value="VIDEO">Video</option>
                  <option value="PODCAST">Podcast</option>
                  <option value="PAPER">Paper</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div>
                <label htmlFor="lr-unit" className="mb-1.5 block text-xs font-medium text-ink">Unit</label>
                <select id="lr-unit" value={progressUnit} onChange={(e) => setProgressUnit(e.target.value as typeof progressUnit)} className="flex h-10 w-full rounded-control border border-border bg-surface px-2.5 text-sm text-ink">
                  <option value="PAGES">Pages</option>
                  <option value="CHAPTERS">Chapters</option>
                  <option value="LESSONS">Lessons</option>
                  <option value="MINUTES">Minutes</option>
                  <option value="PERCENT">Percent</option>
                  <option value="NONE">None</option>
                </select>
              </div>
              <div>
                <label htmlFor="lr-total" className="mb-1.5 block text-xs font-medium text-ink">Total</label>
                <Input id="lr-total" type="number" min={1} value={progressTotal} onChange={(e) => setProgressTotal(e.target.value)} placeholder="Optional" disabled={progressUnit === 'NONE'} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={saving || !title.trim()}>{saving ? 'Saving…' : 'Save item'}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(sessionItem)} onOpenChange={(o) => { if (!o && !savingSession) setSessionItem(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Log study session</DialogTitle>
          </DialogHeader>
          {sessionItem && (
            <form onSubmit={(e) => void handleLogSession(e)} className="space-y-4">
              <div>
                <label htmlFor="ls-topic" className="mb-1.5 block text-xs font-medium text-ink">Topic</label>
                <Input id="ls-topic" value={sessionTopic} onChange={(e) => setSessionTopic(e.target.value)} required maxLength={140} />
              </div>
              <div className={sessionItem.progressUnit === 'NONE' ? '' : 'grid grid-cols-2 gap-3'}>
                <div>
                  <label htmlFor="ls-dur" className="mb-1.5 block text-xs font-medium text-ink">Duration (minutes)</label>
                  <Input id="ls-dur" type="number" min={1} max={1440} value={sessionDuration} onChange={(e) => setSessionDuration(e.target.value)} required />
                </div>
                {sessionItem.progressUnit !== 'NONE' && (
                  <div>
                    <label htmlFor="ls-delta" className="mb-1.5 block text-xs font-medium text-ink">Progress ({sessionItem.progressUnit.toLowerCase()})</label>
                    <Input id="ls-delta" type="number" min={0} value={sessionDelta} onChange={(e) => setSessionDelta(e.target.value)} placeholder="Optional" />
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" disabled={savingSession} onClick={() => setSessionItem(null)}>Cancel</Button>
                <Button type="submit" size="sm" disabled={savingSession}>{savingSession ? 'Saving…' : 'Save session'}</Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
