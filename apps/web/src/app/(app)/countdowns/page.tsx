'use client';

import * as React from 'react';
import { Clock, Pencil, Pin, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { getTodayInTimezone, isValidLocalDate, type LocalDateString } from '@life-tracker/shared-types';
import { AppShell } from '@/components/layout/app-shell';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorState } from '@/components/shared/error-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/features/auth/auth-context';
import { countdownsApi, type CountdownDto } from '@/features/countdowns/api';
import { getApiErrorMessage, getApiErrorRequestId } from '@/lib/api-client';
import { cn, formatReadableDate } from '@/lib/utils';

export default function CountdownsPage() {
  const { user } = useAuth();
  const activeYear = user?.preferences?.activeTrackingYear ?? 2027;
  const todayLocal = getTodayInTimezone(user?.preferences?.timezone ?? 'UTC');
  const [events, setEvents] = React.useState<CountdownDto[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);

  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<CountdownDto | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<CountdownDto | null>(null);

  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [targetDate, setTargetDate] = React.useState(todayLocal);
  const [category, setCategory] = React.useState('Milestone');
  const [recurrence, setRecurrence] = React.useState<'NONE' | 'ANNUAL'>('NONE');
  const [saving, setSaving] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setEvents(await countdownsApi.list(activeYear));
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [activeYear]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setDescription('');
    setTargetDate(todayLocal);
    setCategory('Milestone');
    setRecurrence('NONE');
    setOpen(true);
  };

  const openEdit = (ev: CountdownDto) => {
    setEditing(ev);
    setTitle(ev.title);
    setDescription(ev.description ?? '');
    setTargetDate(ev.targetDate);
    setCategory(ev.category);
    setRecurrence(ev.recurrence);
    setOpen(true);
  };

  const togglePin = async (ev: CountdownDto) => {
    try {
      await countdownsApi.togglePin(ev.id, !ev.isPinned);
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || saving) return;
    if (!isValidLocalDate(targetDate)) {
      toast.error('Please enter a valid target date.');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await countdownsApi.update(editing.id, {
          title: title.trim(),
          description: description.trim() || null,
          targetDate,
          category: category.trim() || 'Milestone',
          recurrence,
        });
        toast.success('Countdown updated.');
      } else {
        await countdownsApi.create({
          title: title.trim(),
          description: description.trim() || null,
          targetDate,
          category: category.trim() || 'Milestone',
          recurrence,
          isPinned: false,
        });
        toast.success('Countdown added.');
      }
      setOpen(false);
      setEditing(null);
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await countdownsApi.remove(deleteTarget.id);
      setDeleteTarget(null);
      toast.success('Countdown removed.');
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
      throw err;
    }
  };

  return (
    <AppShell activeYear={activeYear}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-mono text-[10.5px] font-medium uppercase tracking-[0.1em] text-ink-muted">Countdowns &amp; Events</p>
            <h1 className="mt-1 font-display text-[32px] font-normal tracking-[-0.025em] text-ink sm:text-[38px]">Dates That Matter</h1>
          </div>
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" /> Add countdown
          </Button>
        </div>

        {loading ? (
          <Skeleton className="h-52 rounded-card" />
        ) : error ? (
          <ErrorState title="Unable to load countdowns" message={getApiErrorMessage(error)} requestId={getApiErrorRequestId(error)} onRetry={() => void load()} />
        ) : events.length === 0 ? (
          <EmptyState
            icon={Clock}
            title="No countdowns yet"
            description="Add trips, exams, launches, or recurring annual milestones."
            action={<Button size="sm" onClick={openCreate}>Add countdown</Button>}
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {events.map((ev) => {
              const label = ev.isToday ? 'Today' : ev.daysDelta > 0 ? `${ev.daysRemaining} days left` : `${ev.daysSince} days since`;
              return (
                <Card key={ev.id} className="flex flex-col justify-between p-5 gap-4">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap gap-1.5">
                        <Badge variant="neutral">{ev.category}</Badge>
                        {ev.recurrence === 'ANNUAL' && <Badge variant="accent">Annual</Badge>}
                      </div>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          aria-label={ev.isPinned ? 'Unpin countdown' : 'Pin countdown'}
                          aria-pressed={ev.isPinned}
                          onClick={() => void togglePin(ev)}
                          className={cn('inline-flex h-8 w-8 items-center justify-center rounded-full', ev.isPinned ? 'bg-accent-soft text-accent' : 'text-ink-muted hover:bg-subtle')}
                        >
                          <Pin className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Edit ${ev.title}`}
                          onClick={() => openEdit(ev)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-subtle hover:text-ink"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${ev.title}`}
                          onClick={() => setDeleteTarget(ev)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-subtle hover:text-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <h2 className="mt-3 font-display text-xl font-normal text-ink">{ev.title}</h2>
                    {ev.description && <p className="mt-1 text-xs text-ink-secondary">{ev.description}</p>}
                  </div>
                  <div className="flex items-baseline justify-between border-t border-border pt-3">
                    <span className="font-display text-xl text-accent tabular-nums">{label}</span>
                    <span className="font-mono text-[10.5px] text-ink-muted tabular-nums">{formatReadableDate(ev.effectiveDate)}</span>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) setEditing(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit countdown' : 'New countdown'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div>
              <label htmlFor="cd-title" className="mb-1.5 block text-xs font-medium text-ink">Title</label>
              <Input id="cd-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g., Half Marathon" required maxLength={120} />
            </div>
            <div>
              <label htmlFor="cd-desc" className="mb-1.5 block text-xs font-medium text-ink">Description (optional)</label>
              <Input id="cd-desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Short note..." maxLength={400} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="cd-date" className="mb-1.5 block text-xs font-medium text-ink">Target date</label>
                <Input id="cd-date" type="date" min="2000-01-01" max="9999-12-31" value={targetDate} onChange={(e) => setTargetDate(e.target.value as LocalDateString)} required />
              </div>
              <div>
                <label htmlFor="cd-category" className="mb-1.5 block text-xs font-medium text-ink">Category</label>
                <Input id="cd-category" value={category} onChange={(e) => setCategory(e.target.value)} maxLength={30} />
              </div>
            </div>
            <div>
              <label htmlFor="cd-rec" className="mb-1.5 block text-xs font-medium text-ink">Recurrence</label>
              <select
                id="cd-rec"
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as 'NONE' | 'ANNUAL')}
                className="flex h-10 w-full rounded-control border border-border bg-surface px-3 text-sm text-ink"
              >
                <option value="NONE">One-time</option>
                <option value="ANNUAL">Repeats every year</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={saving || !title.trim()}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Save countdown'}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(v) => { if (!v) setDeleteTarget(null); }}
        title="Delete countdown?"
        description={deleteTarget ? `Remove "${deleteTarget.title}" permanently.` : ''}
        confirmLabel="Delete"
        destructive
        onConfirm={confirmDelete}
      />
    </AppShell>
  );
}
