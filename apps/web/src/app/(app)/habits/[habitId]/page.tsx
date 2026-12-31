'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Pause, Pencil, Play, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { getTodayInTimezone, type LocalDateString } from '@life-tracker/shared-types';
import { AppShell } from '@/components/layout/app-shell';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { ErrorState } from '@/components/shared/error-state';
import { StatCard } from '@/components/shared/stat-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/features/auth/auth-context';
import { habitsApi, type HabitWithLog } from '@/features/habits/api';
import { getApiErrorMessage, getApiErrorRequestId } from '@/lib/api-client';

export default function HabitDetailPage({ params }: { params: Promise<{ habitId: string }> }) {
  const { habitId } = React.use(params);
  const router = useRouter();
  const { user } = useAuth();
  const activeYear = user?.preferences?.activeTrackingYear ?? 2027;
  const todayLocal = getTodayInTimezone(user?.preferences?.timezone ?? 'UTC');
  const [habit, setHabit] = React.useState<HabitWithLog | null>(null);
  const [logs, setLogs] = React.useState<Array<{ id: string; logDate: string; status: string; note: string | null }>>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);

  const [editing, setEditing] = React.useState(false);
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [category, setCategory] = React.useState('');
  const [startDate, setStartDate] = React.useState('');
  const [endDate, setEndDate] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [archiveOpen, setArchiveOpen] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [h, recentLogs] = await Promise.all([
        habitsApi.getOne(habitId),
        habitsApi.listLogs(habitId),
      ]);
      setHabit(h);
      setLogs(recentLogs.slice(0, 14));
      setTitle(h.title);
      setDescription(h.description ?? '');
      setCategory(h.category);
      setStartDate(h.startDate);
      setEndDate(h.endDate ?? '');
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [habitId]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || saving) return;
    setSaving(true);
    try {
      await habitsApi.update(habitId, {
        title: title.trim(),
        description: description.trim() || null,
        category: category.trim() || 'General',
        ...(startDate ? { startDate: startDate as LocalDateString } : {}),
        endDate: endDate ? (endDate as LocalDateString) : null,
      });
      setEditing(false);
      await load();
      toast.success('Habit updated.');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePause = async () => {
    if (!habit) return;
    try {
      if (habit.status === 'PAUSED') await habitsApi.resume(habit.id, todayLocal);
      else await habitsApi.pause(habit.id, todayLocal, null, 'Paused by user');
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleArchive = async () => {
    try {
      await habitsApi.archive(habitId, false);
      toast.success('Habit archived.');
      router.replace('/habits');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
      throw err;
    }
  };

  const handlePermanentDelete = async () => {
    try {
      await habitsApi.archive(habitId, true);
      toast.success('Habit deleted permanently.');
      router.replace('/habits');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
      throw err;
    }
  };

  return (
    <AppShell activeYear={activeYear}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button asChild variant="ghost" size="sm">
            <Link href="/habits"><ArrowLeft className="h-3.5 w-3.5" /> Back to Habits</Link>
          </Button>
          {habit && (
            <div className="flex flex-wrap items-center gap-2">
              {habit.status !== 'ARCHIVED' && (
                <>
                  <Button variant="outline" size="sm" onClick={() => setEditing((v) => !v)}>
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => void handleTogglePause()}>
                    {habit.status === 'PAUSED' ? <><Play className="h-3.5 w-3.5" /> Resume</> : <><Pause className="h-3.5 w-3.5" /> Pause</>}
                  </Button>
                  <Button variant="outline" size="sm" aria-label="Archive habit" onClick={() => setArchiveOpen(true)}>
                    Archive
                  </Button>
                </>
              )}
              <Button variant="outline" size="sm" aria-label="Delete habit" onClick={() => setDeleteOpen(true)}>
                <Trash2 className="h-3.5 w-3.5 text-danger" /> Delete
              </Button>
            </div>
          )}
        </div>

        {loading ? (
          <Skeleton className="h-64 rounded-card" />
        ) : error || !habit ? (
          <ErrorState title="Unable to load habit" message={getApiErrorMessage(error)} requestId={getApiErrorRequestId(error)} onRetry={() => void load()} />
        ) : (
          <>
            {editing ? (
              <Card className="p-5">
                <form onSubmit={(e) => void handleSave(e)} className="space-y-3">
                  <Input aria-label="Habit title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required />
                  <Input aria-label="Habit description" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional description..." maxLength={400} />
                  <Input aria-label="Habit category" value={category} onChange={(e) => setCategory(e.target.value)} maxLength={40} />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="detail-habit-start" className="mb-1 block text-xs font-medium text-ink">Start date</label>
                      <Input id="detail-habit-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
                    </div>
                    <div>
                      <label htmlFor="detail-habit-end" className="mb-1 block text-xs font-medium text-ink">End date (optional)</label>
                      <Input id="detail-habit-end" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => setEditing(false)}>Cancel</Button>
                    <Button type="submit" size="sm" disabled={saving || !title.trim()}>{saving ? 'Saving…' : 'Save changes'}</Button>
                  </div>
                </form>
              </Card>
            ) : (
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="accent">{habit.status.toLowerCase()}</Badge>
                  <Badge variant="neutral">Starts {habit.startDate}</Badge>
                  {habit.endDate && <Badge variant="neutral">Ends {habit.endDate}</Badge>}
                </div>
                <h1 className="mt-2 font-display text-3xl font-normal tracking-[-0.02em] text-ink">{habit.title}</h1>
                {habit.description && <p className="mt-1 text-sm text-ink-secondary">{habit.description}</p>}
              </div>
            )}

            {habit.stats && (
              <div className="grid gap-4 sm:grid-cols-3">
                <StatCard label="Current streak" value={`${habit.stats.currentStreak}${habit.stats.streakUnit === 'WEEKS' ? 'w' : 'd'}`} />
                <StatCard label="Longest streak" value={`${habit.stats.longestStreak}${habit.stats.streakUnit === 'WEEKS' ? 'w' : 'd'}`} />
                <StatCard label="Completion rate" value={`${habit.stats.completionRate}%`} sublabel={`${habit.stats.pausedCount} paused · ${habit.stats.skippedCount} skipped`} />
              </div>
            )}

            <Card>
              <CardHeader><CardTitle>Schedule Version History</CardTitle></CardHeader>
              <CardContent className="divide-y divide-border pt-0">
                {(habit.schedules ?? []).map((s) => (
                  <div key={s.effectiveFrom} className="flex justify-between py-3 text-sm">
                    <span className="font-medium text-ink">{s.scheduleKind}</span>
                    <span className="font-mono text-xs text-ink-muted">from {s.effectiveFrom}</span>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Recent Check-ins ({logs.length})</CardTitle></CardHeader>
              <CardContent className="divide-y divide-border pt-0">
                {logs.length === 0 ? (
                  <p className="py-2 text-xs text-ink-muted">No logs recorded yet.</p>
                ) : logs.map((l) => (
                  <div key={l.id} className="flex items-center justify-between py-2.5 text-sm">
                    <span className="font-mono text-xs text-ink-muted">{l.logDate}</span>
                    <Badge variant={l.status === 'COMPLETED' ? 'accent' : 'neutral'}>{l.status.toLowerCase()}</Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          </>
        )}
      </div>

      <ConfirmDialog
        open={archiveOpen}
        onOpenChange={setArchiveOpen}
        title="Archive habit?"
        description="Archived habits stop counting as due today while keeping past history intact."
        confirmLabel="Archive"
        destructive
        onConfirm={handleArchive}
      />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete habit permanently?"
        description="This deletes the habit and all historical logs permanently."
        confirmLabel="Delete permanently"
        destructive
        onConfirm={handlePermanentDelete}
      />
    </AppShell>
  );
}
