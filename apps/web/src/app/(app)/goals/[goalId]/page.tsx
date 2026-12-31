'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Check, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { LocalDateString } from '@life-tracker/shared-types';
import { AppShell } from '@/components/layout/app-shell';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { ErrorState } from '@/components/shared/error-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/features/auth/auth-context';
import { goalsApi, type GoalDto } from '@/features/goals/api';
import { getApiErrorMessage, getApiErrorRequestId } from '@/lib/api-client';
import { cn } from '@/lib/utils';

const GOAL_STATUSES = [
  'NOT_STARTED',
  'IN_PROGRESS',
  'AT_RISK',
  'COMPLETED',
  'PAUSED',
  'ABANDONED',
] as const;

export default function GoalDetailPage({ params }: { params: Promise<{ goalId: string }> }) {
  const { goalId } = React.use(params);
  const router = useRouter();
  const { user } = useAuth();
  const activeYear = user?.preferences?.activeTrackingYear ?? 2027;
  const [goal, setGoal] = React.useState<GoalDto | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);

  const [editing, setEditing] = React.useState(false);
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [category, setCategory] = React.useState('');
  const [status, setStatus] = React.useState('IN_PROGRESS');
  const [targetDate, setTargetDate] = React.useState('');
  const [manualPct, setManualPct] = React.useState('0');
  const [saving, setSaving] = React.useState(false);

  const [togglingId, setTogglingId] = React.useState<string | null>(null);
  const [newMilestone, setNewMilestone] = React.useState('');
  const [addingMs, setAddingMs] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const g = await goalsApi.getOne(goalId);
      setGoal(g);
      setTitle(g.title);
      setDescription(g.description ?? '');
      setCategory(g.category);
      setStatus(g.status);
      setTargetDate(g.targetDate ?? '');
      setManualPct(String(g.progressPct));
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [goalId]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goal || !title.trim() || saving) return;
    setSaving(true);
    try {
      const updated = await goalsApi.update(goalId, {
        title: title.trim(),
        description: description.trim() || null,
        category: category.trim() || 'Personal',
        status,
        targetDate: targetDate ? (targetDate as LocalDateString) : null,
        ...(goal.progressMode === 'MANUAL'
          ? { manualProgressPct: Math.max(0, Math.min(100, Number(manualPct) || 0)) }
          : {}),
      });
      setGoal(updated);
      setEditing(false);
      toast.success('Goal updated.');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (msId: string, nextCompleted: boolean) => {
    if (togglingId === msId) return;
    setTogglingId(msId);
    try {
      setGoal(await goalsApi.toggleMilestone(goalId, msId, nextCompleted));
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setTogglingId(null);
    }
  };

  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMilestone.trim() || addingMs) return;
    setAddingMs(true);
    try {
      await goalsApi.addMilestone(goalId, { title: newMilestone.trim() });
      setNewMilestone('');
      await load();
      toast.success('Milestone added.');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setAddingMs(false);
    }
  };

  const handleDeleteMilestone = async (msId: string) => {
    try {
      await goalsApi.deleteMilestone(goalId, msId);
      await load();
      toast.success('Milestone removed.');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleDeleteGoal = async () => {
    try {
      await goalsApi.delete(goalId);
      toast.success('Goal deleted.');
      router.replace('/goals');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
      throw err;
    }
  };

  return (
    <AppShell activeYear={goal?.trackingYear ?? activeYear}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button asChild variant="ghost" size="sm">
            <Link href="/goals"><ArrowLeft className="h-3.5 w-3.5" /> Back to Goals</Link>
          </Button>
          {goal && (
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setEditing((v) => !v)}>
                <Pencil className="h-3.5 w-3.5" /> Edit goal
              </Button>
              <Button variant="outline" size="sm" aria-label="Delete goal" onClick={() => setDeleteOpen(true)}>
                <Trash2 className="h-3.5 w-3.5 text-danger" /> Delete goal
              </Button>
            </div>
          )}
        </div>

        {loading ? (
          <Skeleton className="h-64 rounded-card" />
        ) : error || !goal ? (
          <ErrorState title="Unable to load goal" message={getApiErrorMessage(error)} requestId={getApiErrorRequestId(error)} onRetry={() => void load()} />
        ) : (
          <>
            {editing ? (
              <Card className="p-6">
                <form onSubmit={(e) => void handleSaveGoal(e)} className="space-y-4">
                  <Input aria-label="Goal title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} required />
                  <Textarea aria-label="Goal description" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional description..." maxLength={4000} />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input aria-label="Goal category" value={category} onChange={(e) => setCategory(e.target.value)} maxLength={40} />
                    <select
                      aria-label="Goal status"
                      value={status}
                      onChange={(e) => setStatus(e.target.value)}
                      className="h-10 rounded-control border border-border-strong bg-surface px-3 text-sm text-ink"
                    >
                      {GOAL_STATUSES.map((s) => (
                        <option key={s} value={s}>{s.replace('_', ' ')}</option>
                      ))}
                    </select>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="detail-goal-target" className="mb-1 block text-xs font-medium text-ink">Target date</label>
                      <Input id="detail-goal-target" type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
                    </div>
                    {goal.progressMode === 'MANUAL' && (
                      <div>
                        <label htmlFor="detail-goal-pct" className="mb-1 block text-xs font-medium text-ink">Progress (%)</label>
                        <Input id="detail-goal-pct" type="number" min={0} max={100} value={manualPct} onChange={(e) => setManualPct(e.target.value)} />
                      </div>
                    )}
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => setEditing(false)}>Cancel</Button>
                    <Button type="submit" size="sm" disabled={saving || !title.trim()}>{saving ? 'Saving…' : 'Save changes'}</Button>
                  </div>
                </form>
              </Card>
            ) : (
              <Card className="p-6 space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={goal.progressPct === 100 || goal.status === 'COMPLETED' ? 'accent' : 'neutral'}>
                    {goal.status.toLowerCase().replace('_', ' ')}
                  </Badge>
                  <Badge variant="neutral">{goal.category}</Badge>
                  {goal.targetDate && <Badge variant="neutral">Due {goal.targetDate}</Badge>}
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <h1 className="font-display text-3xl font-normal tracking-[-0.02em] text-ink">{goal.title}</h1>
                  <span className="font-mono text-2xl font-medium text-accent tabular-nums">{goal.progressPct}%</span>
                </div>
                {goal.description && <p className="whitespace-pre-line text-sm text-ink-secondary">{goal.description}</p>}
                <Progress value={goal.progressPct} aria-label={`${goal.title} progress`} className="h-2" />
              </Card>
            )}

            <Card>
              <CardHeader><CardTitle>Milestones</CardTitle></CardHeader>
              <CardContent className="space-y-4 pt-0">
                <form onSubmit={(e) => void handleAddMilestone(e)} className="flex gap-2">
                  <Input
                    aria-label="New milestone title"
                    value={newMilestone}
                    onChange={(e) => setNewMilestone(e.target.value)}
                    placeholder="Add a milestone..."
                    maxLength={160}
                  />
                  <Button type="submit" size="sm" disabled={addingMs || !newMilestone.trim()}>
                    <Plus className="h-3.5 w-3.5" /> {addingMs ? 'Adding…' : 'Add'}
                  </Button>
                </form>
                <div className="divide-y divide-border">
                  {goal.milestones.length === 0 ? (
                    <p className="py-2 text-xs text-ink-muted">No milestones yet.</p>
                  ) : (
                    goal.milestones.map((m) => (
                      <div key={m.id} className="flex items-center justify-between gap-2 py-3">
                        <button
                          type="button"
                          disabled={togglingId === m.id}
                          aria-pressed={m.isCompleted}
                          aria-label={`Mark milestone ${m.title} ${m.isCompleted ? 'incomplete' : 'complete'}`}
                          onClick={() => void toggle(m.id, !m.isCompleted)}
                          className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:opacity-60"
                        >
                          <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border', m.isCompleted ? 'border-accent bg-accent text-white' : 'border-border-strong')}>
                            {m.isCompleted && <Check className="h-3 w-3" strokeWidth={2.5} />}
                          </span>
                          <span className={cn('truncate text-sm', m.isCompleted ? 'text-ink-muted line-through' : 'text-ink')}>{m.title}</span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete milestone ${m.title}`}
                          onClick={() => void handleDeleteMilestone(m.id)}
                          className="rounded-full p-1 text-ink-muted hover:bg-subtle hover:text-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete goal?"
        description="This permanently removes the goal, its milestones, and progress logs."
        confirmLabel="Delete"
        destructive
        onConfirm={handleDeleteGoal}
      />
    </AppShell>
  );
}
