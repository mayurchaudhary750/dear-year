'use client';

import * as React from 'react';
import Link from 'next/link';
import { Pencil, Plus, Target, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { getTodayInTimezone, type LocalDateString } from '@life-tracker/shared-types';
import { AppShell } from '@/components/layout/app-shell';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorState } from '@/components/shared/error-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/features/auth/auth-context';
import { goalsApi, type GoalDto } from '@/features/goals/api';
import { getApiErrorMessage, getApiErrorRequestId } from '@/lib/api-client';

const GOAL_STATUSES = [
  'NOT_STARTED',
  'IN_PROGRESS',
  'AT_RISK',
  'COMPLETED',
  'PAUSED',
  'ABANDONED',
] as const;

export default function GoalsPage() {
  const { user } = useAuth();
  const activeYear = user?.preferences?.activeTrackingYear ?? 2027;
  const todayLocal = getTodayInTimezone(user?.preferences?.timezone ?? 'UTC');
  const [goals, setGoals] = React.useState<GoalDto[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);

  const [createOpen, setCreateOpen] = React.useState(false);
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [category, setCategory] = React.useState('Personal');
  const [progressMode, setProgressMode] = React.useState<'MILESTONE' | 'MANUAL'>('MILESTONE');
  const [targetDate, setTargetDate] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  const [editGoal, setEditGoal] = React.useState<GoalDto | null>(null);
  const [editTitle, setEditTitle] = React.useState('');
  const [editDescription, setEditDescription] = React.useState('');
  const [editCategory, setEditCategory] = React.useState('');
  const [editStatus, setEditStatus] = React.useState('IN_PROGRESS');
  const [editTargetDate, setEditTargetDate] = React.useState('');
  const [editManualPct, setEditManualPct] = React.useState('0');
  const [savingEdit, setSavingEdit] = React.useState(false);

  const [deleteTarget, setDeleteTarget] = React.useState<GoalDto | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setGoals(await goalsApi.list({ year: activeYear }));
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [activeYear]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const createGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || saving) return;
    setSaving(true);
    const defaultStart =
      Number(todayLocal.slice(0, 4)) === activeYear ? todayLocal : (`${activeYear}-01-01` as LocalDateString);
    try {
      await goalsApi.create({
        trackingYear: activeYear,
        title: title.trim(),
        description: description.trim() || null,
        category: category.trim() || 'Personal',
        timeframe: 'ANNUAL',
        startDate: defaultStart,
        targetDate: targetDate ? (targetDate as LocalDateString) : null,
        progressMode,
      });
      setTitle('');
      setDescription('');
      setTargetDate('');
      setCreateOpen(false);
      toast.success('Goal created.');
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (g: GoalDto) => {
    setEditGoal(g);
    setEditTitle(g.title);
    setEditDescription(g.description ?? '');
    setEditCategory(g.category);
    setEditStatus(g.status);
    setEditTargetDate(g.targetDate ?? '');
    setEditManualPct(String(g.progressPct));
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editGoal || !editTitle.trim() || savingEdit) return;
    setSavingEdit(true);
    try {
      await goalsApi.update(editGoal.id, {
        title: editTitle.trim(),
        description: editDescription.trim() || null,
        category: editCategory.trim() || 'Personal',
        status: editStatus,
        targetDate: editTargetDate ? (editTargetDate as LocalDateString) : null,
        ...(editGoal.progressMode === 'MANUAL'
          ? { manualProgressPct: Math.max(0, Math.min(100, Number(editManualPct) || 0)) }
          : {}),
      });
      setEditGoal(null);
      toast.success('Goal updated.');
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSavingEdit(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await goalsApi.delete(deleteTarget.id);
      setDeleteTarget(null);
      toast.success('Goal deleted.');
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
            <p className="font-mono text-[10.5px] font-medium uppercase tracking-[0.1em] text-ink-muted">Goals</p>
            <h1 className="mt-1 font-display text-[32px] font-normal tracking-[-0.025em] text-ink sm:text-[38px]">
              Direction &amp; Milestones
            </h1>
          </div>
          <Button size="sm" onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" /> New goal</Button>
        </div>

        {loading ? (
          <Skeleton className="h-60 rounded-card" />
        ) : error ? (
          <ErrorState title="Unable to load goals" message={getApiErrorMessage(error)} requestId={getApiErrorRequestId(error)} onRetry={() => void load()} />
        ) : goals.length === 0 ? (
          <EmptyState
            icon={Target}
            title={`No goals for ${activeYear} yet`}
            description="Create an annual or quarterly goal and break it into milestones."
            action={<Button size="sm" onClick={() => setCreateOpen(true)}>Create goal</Button>}
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {goals.map((g) => (
              <Card key={g.id} className="p-6 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="neutral">{g.category}</Badge>
                    <Badge variant={g.status === 'COMPLETED' ? 'accent' : 'neutral'}>
                      {g.status.toLowerCase().replace('_', ' ')}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="mr-1 font-mono text-sm font-medium text-accent tabular-nums">{g.progressPct}%</span>
                    <button
                      type="button"
                      aria-label={`Edit goal ${g.title}`}
                      onClick={() => openEdit(g)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-subtle hover:text-ink"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete goal ${g.title}`}
                      onClick={() => setDeleteTarget(g)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-subtle hover:text-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <Link href={`/goals/${g.id}`} className="block font-display text-xl font-normal text-ink hover:text-accent">
                  {g.title}
                </Link>
                {g.description && <p className="line-clamp-2 text-xs text-ink-secondary">{g.description}</p>}
                <Progress value={g.progressPct} aria-label={`${g.title} progress`} className="h-2" />
                <p className="font-mono text-[11px] text-ink-muted tabular-nums">
                  {g.progressMode === 'MILESTONE'
                    ? `${g.milestones.filter((m) => m.isCompleted).length} / ${g.milestones.length} milestones`
                    : `${g.progressMode.toLowerCase()} progress`}
                  {g.targetDate ? ` · Due ${g.targetDate}` : ''}
                </p>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Create goal</DialogTitle></DialogHeader>
          <form onSubmit={(e) => void createGoal(e)} className="mt-4 space-y-4">
            <Input aria-label="Goal title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Goal title..." maxLength={160} required />
            <Textarea aria-label="Goal description" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Why does this matter? (optional)" maxLength={4000} />
            <div className="grid grid-cols-2 gap-3">
              <Input aria-label="Goal category" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" maxLength={40} />
              <select
                aria-label="Progress mode"
                value={progressMode}
                onChange={(e) => setProgressMode(e.target.value as 'MILESTONE' | 'MANUAL')}
                className="h-10 rounded-control border border-border-strong bg-surface px-3 text-sm text-ink"
              >
                <option value="MILESTONE">Milestones</option>
                <option value="MANUAL">Manual %</option>
              </select>
            </div>
            <div>
              <label htmlFor="goal-create-target" className="mb-1 block text-xs font-medium text-ink">Target date (optional)</label>
              <Input id="goal-create-target" type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={saving || !title.trim()}>{saving ? 'Saving…' : 'Create goal'}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(editGoal)} onOpenChange={(v) => { if (!v) setEditGoal(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit goal</DialogTitle></DialogHeader>
          <form onSubmit={(e) => void saveEdit(e)} className="mt-4 space-y-4">
            <Input aria-label="Edit goal title" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} maxLength={160} required />
            <Textarea aria-label="Edit goal description" value={editDescription} onChange={(e) => setEditDescription(e.target.value)} placeholder="Optional description..." maxLength={4000} />
            <div className="grid grid-cols-2 gap-3">
              <Input aria-label="Edit goal category" value={editCategory} onChange={(e) => setEditCategory(e.target.value)} maxLength={40} />
              <select
                aria-label="Edit goal status"
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value)}
                className="h-10 rounded-control border border-border-strong bg-surface px-3 text-sm text-ink"
              >
                {GOAL_STATUSES.map((s) => (
                  <option key={s} value={s}>{s.replace('_', ' ')}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="goal-edit-target" className="mb-1 block text-xs font-medium text-ink">Target date</label>
                <Input id="goal-edit-target" type="date" value={editTargetDate} onChange={(e) => setEditTargetDate(e.target.value)} />
              </div>
              {editGoal?.progressMode === 'MANUAL' && (
                <div>
                  <label htmlFor="goal-edit-pct" className="mb-1 block text-xs font-medium text-ink">Progress (%)</label>
                  <Input id="goal-edit-pct" type="number" min={0} max={100} value={editManualPct} onChange={(e) => setEditManualPct(e.target.value)} />
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" disabled={savingEdit} onClick={() => setEditGoal(null)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={savingEdit || !editTitle.trim()}>{savingEdit ? 'Saving…' : 'Save changes'}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(v) => { if (!v) setDeleteTarget(null); }}
        title="Delete goal?"
        description={deleteTarget ? `Permanently delete "${deleteTarget.title}" and all its milestones.` : ''}
        confirmLabel="Delete"
        destructive
        onConfirm={confirmDelete}
      />
    </AppShell>
  );
}
