'use client';

import * as React from 'react';
import Link from 'next/link';
import { Check, CheckSquare, Pause, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { getTodayInTimezone, type LocalDateString } from '@life-tracker/shared-types';
import { AppShell } from '@/components/layout/app-shell';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorState } from '@/components/shared/error-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/features/auth/auth-context';
import { habitsApi, type HabitWithLog } from '@/features/habits/api';
import { getApiErrorMessage, getApiErrorRequestId } from '@/lib/api-client';
import { cn, formatShortDate } from '@/lib/utils';

export default function HabitsPage() {
  const { user } = useAuth();
  const todayLocal = getTodayInTimezone(user?.preferences?.timezone ?? 'UTC');
  const activeYear = user?.preferences?.activeTrackingYear ?? 2027;
  const [habits, setHabits] = React.useState<HabitWithLog[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);
  const [addOpen, setAddOpen] = React.useState(false);
  const [title, setTitle] = React.useState('');
  const [category, setCategory] = React.useState('Personal');
  const [startDate, setStartDate] = React.useState(todayLocal);
  const [scheduleKind, setScheduleKind] = React.useState<'DAILY' | 'WEEKLY_COUNT'>('DAILY');
  const [saving, setSaving] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<HabitWithLog | null>(null);

  React.useEffect(() => {
    setStartDate(todayLocal);
  }, [todayLocal]);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setHabits(await habitsApi.list({ date: todayLocal }));
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [todayLocal]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const createHabit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || saving) return;
    setSaving(true);
    try {
      await habitsApi.create({
        title: title.trim(),
        category: category.trim() || 'Personal',
        habitType: 'BOOLEAN',
        startDate: startDate as LocalDateString,
        scheduleKind,
        ...(scheduleKind === 'WEEKLY_COUNT' ? { timesPerWeek: 4 } : {}),
      });
      setTitle('');
      setAddOpen(false);
      toast.success('Habit created.');
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const toggleLog = async (h: HabitWithLog) => {
    if (busyId === h.id) return;
    if (h.startDate > todayLocal) {
      toast.info(`Starts on ${formatShortDate(h.startDate)}. Edit its start date to begin today.`);
      return;
    }
    if (h.endDate && h.endDate < todayLocal) {
      toast.info(`Ended on ${formatShortDate(h.endDate)}.`);
      return;
    }
    setBusyId(h.id);
    const done = h.logOnDate?.status === 'COMPLETED';
    try {
      if (done) await habitsApi.deleteLog(h.id, todayLocal);
      else await habitsApi.upsertLog(h.id, todayLocal, { status: 'COMPLETED' });
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const togglePause = async (h: HabitWithLog) => {
    if (busyId === h.id) return;
    setBusyId(h.id);
    try {
      if (h.status === 'PAUSED') await habitsApi.resume(h.id, todayLocal);
      else await habitsApi.pause(h.id, todayLocal, null, 'Paused by user');
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await habitsApi.archive(deleteTarget.id, true);
      setDeleteTarget(null);
      toast.success('Habit deleted.');
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
      throw err;
    }
  };

  return (
    <AppShell activeYear={activeYear}>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-[10.5px] font-medium uppercase tracking-[0.1em] text-ink-muted">Habits</p>
            <h1 className="mt-1 font-display text-[32px] font-normal tracking-[-0.025em] text-ink sm:text-[38px]">Daily Rhythms</h1>
          </div>
          <Button size="sm" onClick={() => setAddOpen(true)}><Plus className="h-4 w-4" /> New habit</Button>
        </div>

        {loading ? (
          <Skeleton className="h-64 w-full rounded-card" />
        ) : error ? (
          <ErrorState title="Unable to load habits" message={getApiErrorMessage(error)} requestId={getApiErrorRequestId(error)} onRetry={() => void load()} />
        ) : habits.length === 0 ? (
          <EmptyState
            icon={CheckSquare}
            title="No habits yet"
            description="Create your first habit to start checking it off daily."
            action={<Button size="sm" onClick={() => setAddOpen(true)}>Create habit</Button>}
          />
        ) : (
          <Card className="divide-y divide-border">
            {habits.map((h) => {
              const done = h.logOnDate?.status === 'COMPLETED';
              const isFuture = h.startDate > todayLocal;
              const isEnded = Boolean(h.endDate && h.endDate < todayLocal);
              const canLogToday = !isFuture && !isEnded && h.status !== 'ARCHIVED';
              return (
                <div key={h.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <button
                      type="button"
                      disabled={!canLogToday || busyId === h.id}
                      aria-label={
                        isFuture
                          ? `${h.title} starts on ${h.startDate}`
                          : isEnded
                            ? `${h.title} ended on ${h.endDate}`
                            : `Mark ${h.title} ${done ? 'incomplete' : 'complete'}`
                      }
                      onClick={() => void toggleLog(h)}
                      className={cn(
                        'flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border transition-colors disabled:cursor-not-allowed disabled:opacity-45',
                        done ? 'border-accent bg-accent text-white' : 'border-border-strong bg-surface',
                      )}
                    >
                      {done && <Check className="h-3.5 w-3.5" strokeWidth={2.4} />}
                    </button>
                    <div className="min-w-0">
                      <Link href={`/habits/${h.id}`} className="block truncate text-sm font-medium text-ink hover:text-accent">
                        {h.title}
                      </Link>
                      <p className="font-mono text-[10.5px] text-ink-muted">
                        {h.category} · {h.effectiveSchedule?.scheduleKind ?? 'DAILY'}
                        {isFuture ? ` · Starts ${formatShortDate(h.startDate)}` : ''}
                        {isEnded ? ` · Ended ${formatShortDate(h.endDate!)}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex w-full items-center gap-1.5 pl-9 sm:w-auto sm:pl-0">
                    {isFuture ? (
                      <Badge variant="ribbon">Starts {formatShortDate(h.startDate)}</Badge>
                    ) : (
                      <Badge variant={h.status === 'ACTIVE' ? 'accent' : 'neutral'}>{h.status.toLowerCase()}</Badge>
                    )}
                    {h.status !== 'ARCHIVED' && (
                      <Button variant="ghost" size="sm" disabled={busyId === h.id} onClick={() => void togglePause(h)}>
                        {h.status === 'PAUSED' ? <><Play className="h-3.5 w-3.5" /> Resume</> : <><Pause className="h-3.5 w-3.5" /> Pause</>}
                      </Button>
                    )}
                    <Link
                      href={`/habits/${h.id}`}
                      aria-label={`Edit habit ${h.title}`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-subtle hover:text-ink"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Link>
                    <button
                      type="button"
                      aria-label={`Delete habit ${h.title}`}
                      onClick={() => setDeleteTarget(h)}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-subtle hover:text-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </Card>
        )}
      </div>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create habit</DialogTitle>
            <DialogDescription>Cadence changes later are versioned forward cleanly.</DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void createHabit(e)} className="mt-4 space-y-4">
            <Input aria-label="Habit title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Habit title..." maxLength={120} required />
            <div className="grid grid-cols-2 gap-3">
              <Input aria-label="Habit category" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" maxLength={40} />
              <select aria-label="Habit schedule" value={scheduleKind} onChange={(e) => setScheduleKind(e.target.value as 'DAILY' | 'WEEKLY_COUNT')} className="h-10 rounded-control border border-border-strong bg-surface px-3 text-sm">
                <option value="DAILY">Daily</option>
                <option value="WEEKLY_COUNT">4× per week</option>
              </select>
            </div>
            <div>
              <label htmlFor="habit-start-date" className="mb-1 block text-xs font-medium text-ink">Start date</label>
              <Input id="habit-start-date" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value as LocalDateString)} required />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={saving || !title.trim()}>{saving ? 'Saving…' : 'Create habit'}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(v) => { if (!v) setDeleteTarget(null); }}
        title="Delete habit?"
        description={deleteTarget ? `Permanently delete "${deleteTarget.title}" and all its logs.` : ''}
        confirmLabel="Delete"
        destructive
        onConfirm={confirmDelete}
      />
    </AppShell>
  );
}
