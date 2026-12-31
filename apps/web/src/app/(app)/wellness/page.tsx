'use client';

import * as React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Line, LineChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { toast } from 'sonner';
import { getTodayInTimezone, type LocalDateString } from '@life-tracker/shared-types';
import { AppShell } from '@/components/layout/app-shell';
import { ErrorState } from '@/components/shared/error-state';
import { StatCard } from '@/components/shared/stat-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/features/auth/auth-context';
import {
  wellnessApi,
  type MoodLogDto,
  type MoodSummaryDto,
  type WeightLogDto,
  type WellnessAnalyticsDto,
  type WorkoutDto,
} from '@/features/wellness/api';
import { getApiErrorMessage, getApiErrorRequestId } from '@/lib/api-client';
import { cn } from '@/lib/utils';

const MOODS = [
  { score: 1, label: 'Low', dot: 'bg-[var(--mood-1)]' },
  { score: 2, label: 'Heavy', dot: 'bg-[var(--mood-2)]' },
  { score: 3, label: 'Steady', dot: 'bg-[var(--mood-3)]' },
  { score: 4, label: 'Good', dot: 'bg-[var(--mood-4)]' },
  { score: 5, label: 'Great', dot: 'bg-[var(--mood-5)]' },
];

export default function WellnessPage() {
  const { user } = useAuth();
  const activeYear = user?.preferences?.activeTrackingYear ?? 2027;
  const todayLocal = getTodayInTimezone(user?.preferences?.timezone ?? 'UTC');
  const [moods, setMoods] = React.useState<MoodLogDto[]>([]);
  const [moodCursor, setMoodCursor] = React.useState<string | null>(null);
  const [workouts, setWorkouts] = React.useState<WorkoutDto[]>([]);
  const [workoutCursor, setWorkoutCursor] = React.useState<string | null>(null);
  const [weights, setWeights] = React.useState<WeightLogDto[]>([]);
  const [moodSummary, setMoodSummary] = React.useState<MoodSummaryDto | null>(null);
  const [wellnessSummary, setWellnessSummary] = React.useState<WellnessAnalyticsDto | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);

  const [score, setScore] = React.useState(4);
  const [note, setNote] = React.useState('');
  const [savingMood, setSavingMood] = React.useState(false);

  const [workoutOpen, setWorkoutOpen] = React.useState(false);
  const [woTitle, setWoTitle] = React.useState('');
  const [woType, setWoType] = React.useState('RUNNING');
  const [woDate, setWoDate] = React.useState(todayLocal);
  const [woMinutes, setWoMinutes] = React.useState('30');
  const [savingWo, setSavingWo] = React.useState(false);

  const [weightOpen, setWeightOpen] = React.useState(false);
  const [wtDate, setWtDate] = React.useState(todayLocal);
  const [wtValue, setWtValue] = React.useState('');
  const [savingWt, setSavingWt] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [m, w, wt, ms, wa] = await Promise.all([
        wellnessApi.listMoods({ from: `${activeYear}-01-01`, to: `${activeYear}-12-31` }),
        wellnessApi.listWorkouts({ from: `${activeYear}-01-01`, to: `${activeYear}-12-31` }),
        wellnessApi.listWeight({ from: `${activeYear}-01-01`, to: `${activeYear}-12-31` }),
        wellnessApi.moodSummary({ from: `${activeYear}-01-01`, to: `${activeYear}-12-31` }),
        wellnessApi.analyticsWellness(activeYear),
      ]);
      setMoods(m.data);
      setMoodCursor(m.pageInfo.nextCursor);
      setWorkouts(w.data);
      setWorkoutCursor(w.pageInfo.nextCursor);
      setWeights(wt);
      setMoodSummary(ms);
      setWellnessSummary(wa);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [activeYear]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const loadMoreMoods = async () => {
    if (!moodCursor) return;
    try {
      const res = await wellnessApi.listMoods({ from: `${activeYear}-01-01`, to: `${activeYear}-12-31`, cursor: moodCursor });
      setMoods((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        return [...prev, ...res.data.filter((x) => !seen.has(x.id))];
      });
      setMoodCursor(res.pageInfo.nextCursor);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const loadMoreWorkouts = async () => {
    if (!workoutCursor) return;
    try {
      const res = await wellnessApi.listWorkouts({ from: `${activeYear}-01-01`, to: `${activeYear}-12-31`, cursor: workoutCursor });
      setWorkouts((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        return [...prev, ...res.data.filter((x) => !seen.has(x.id))];
      });
      setWorkoutCursor(res.pageInfo.nextCursor);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const addMood = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingMood) return;
    setSavingMood(true);
    try {
      await wellnessApi.createMood({ entryDate: todayLocal, score, factors: [], note: note.trim() || null });
      setNote('');
      toast.success('Mood logged.');
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSavingMood(false);
    }
  };

  const isImperial = user?.preferences?.unitSystem === 'IMPERIAL';
  const unitLabel = isImperial ? 'lb' : 'kg';
  const toUnit = (grams: number) => (isImperial ? grams / 453.59237 : grams / 1000);

  const handleCreateWorkout = async (e: React.FormEvent) => {
    e.preventDefault();
    const mins = Number(woMinutes);
    if (!woTitle.trim() || !Number.isInteger(mins) || mins < 1 || savingWo) return;
    setSavingWo(true);
    try {
      await wellnessApi.createWorkout({
        workoutDate: woDate,
        activityType: woType,
        title: woTitle.trim(),
        durationMinutes: mins,
      });
      setWoTitle('');
      setWorkoutOpen(false);
      toast.success('Workout logged.');
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSavingWo(false);
    }
  };

  const handleCreateWeight = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(wtValue);
    if (!Number.isFinite(val) || val <= 0 || savingWt) return;
    const weightGrams = Math.round(isImperial ? val * 453.59237 : val * 1000);
    if (weightGrams < 10_000 || weightGrams > 500_000) {
      toast.error(`Enter a realistic body weight in ${unitLabel}.`);
      return;
    }
    setSavingWt(true);
    try {
      await wellnessApi.createWeight({ logDate: wtDate, weightGrams });
      setWtValue('');
      setWeightOpen(false);
      toast.success('Weight logged.');
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSavingWt(false);
    }
  };

  const handleDeleteMood = async (id: string) => {
    try {
      await wellnessApi.deleteMood(id);
      toast.success('Mood log deleted.');
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleDeleteWorkout = async (id: string) => {
    try {
      await wellnessApi.deleteWorkout(id);
      toast.success('Workout deleted.');
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleDeleteWeight = async (id: string) => {
    try {
      await wellnessApi.deleteWeight(id);
      toast.success('Weight log deleted.');
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const avgMoodValue = moodSummary?.averageScore != null ? moodSummary.averageScore.toFixed(1) : '—';
  const moodCount = moodSummary?.sampleSize ?? moods.length;
  const totalMin = wellnessSummary?.fitness.totalDurationMinutes ?? workouts.reduce((s, w) => s + w.durationMinutes, 0);
  const workoutCount = wellnessSummary?.fitness.sampleSize ?? workouts.length;
  const latestWt = weights[weights.length - 1];

  return (
    <AppShell activeYear={activeYear}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.06em] text-ink-muted">Wellness · {activeYear}</p>
            <h1 className="mt-1 font-display text-[32px] font-normal tracking-[-0.025em] text-ink sm:text-[38px]">Mood, Movement &amp; Rest</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setWorkoutOpen(true)}>
              <Plus className="h-4 w-4" /> Log workout
            </Button>
            <Button variant="outline" size="sm" onClick={() => setWeightOpen(true)}>
              <Plus className="h-4 w-4" /> Log weight
            </Button>
          </div>
        </div>

        {loading ? (
          <Skeleton className="h-64 rounded-card" />
        ) : error ? (
          <ErrorState title="Unable to load wellness data" message={getApiErrorMessage(error)} requestId={getApiErrorRequestId(error)} onRetry={() => void load()} />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
              <StatCard className="p-4 sm:p-5 [&>p:first-of-type]:text-2xl sm:[&>p:first-of-type]:text-[34px]" label="Avg mood" value={avgMoodValue === '—' ? '—' : `${avgMoodValue} / 5`} sublabel={`n = ${moodCount} logs`} />
              <StatCard className="p-4 sm:p-5 [&>p:first-of-type]:text-2xl sm:[&>p:first-of-type]:text-[34px]" label="Active time" value={`${totalMin} min`} sublabel={`${workoutCount} workouts`} />
              <StatCard
                className="col-span-2 p-4 sm:col-span-1 sm:p-5 [&>p:first-of-type]:text-2xl sm:[&>p:first-of-type]:text-[34px]"
                label="Latest weight"
                value={latestWt ? `${toUnit(latestWt.weightGrams).toFixed(1)} ${unitLabel}` : '—'}
                sublabel={latestWt?.rolling7DayAvgGrams ? `7d avg: ${toUnit(latestWt.rolling7DayAvgGrams).toFixed(1)} ${unitLabel}` : 'Requires ≥ 3 logs in 7d'}
              />
            </div>

            <Tabs defaultValue="mood" className="space-y-4">
              <TabsList>
                <TabsTrigger value="mood">Mood</TabsTrigger>
                <TabsTrigger value="fitness">Fitness</TabsTrigger>
                <TabsTrigger value="weight">Weight</TabsTrigger>
              </TabsList>

              <TabsContent value="mood" className="space-y-4">
                <Card className="p-5">
                  <form onSubmit={(e) => void addMood(e)} className="space-y-4">
                    <div className="grid grid-cols-5 gap-2">
                      {MOODS.map((m) => (
                        <button
                          key={m.score}
                          type="button"
                          aria-pressed={score === m.score}
                          onClick={() => setScore(m.score)}
                          className={cn('flex flex-col items-center gap-1.5 rounded-control border py-2.5 text-xs font-medium', score === m.score ? 'border-accent bg-accent-soft text-accent-soft-ink' : 'border-border bg-canvas text-ink-secondary')}
                        >
                          <span className={cn('h-4 w-4 rounded-full', m.dot)} />
                          {m.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <Input aria-label="Optional mood note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional note..." />
                      <Button type="submit" size="sm" disabled={savingMood}>{savingMood ? 'Saving…' : 'Log mood'}</Button>
                    </div>
                  </form>
                </Card>

                <Card className="divide-y divide-border">
                  {moods.length === 0 ? (
                    <p className="p-6 text-xs text-ink-muted">No mood logs recorded for {activeYear} yet.</p>
                  ) : moods.map((m) => (
                    <div key={m.id} className="flex items-center justify-between gap-2 p-4 text-sm">
                      <span className="min-w-0 truncate">Score {m.score}/5 {m.note ? `· ${m.note}` : ''}</span>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="font-mono text-xs text-ink-muted tabular-nums">{m.entryDate}</span>
                        <button
                          type="button"
                          aria-label={`Delete mood log ${m.entryDate}`}
                          onClick={() => void handleDeleteMood(m.id)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-subtle hover:text-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                  {moodCursor && (
                    <div className="flex justify-center p-3">
                      <Button variant="outline" size="sm" onClick={() => void loadMoreMoods()}>Load more</Button>
                    </div>
                  )}
                </Card>
              </TabsContent>

              <TabsContent value="fitness">
                <Card className="divide-y divide-border">
                  {workouts.length === 0 ? (
                    <p className="p-6 text-xs text-ink-muted">No workouts logged for {activeYear} yet.</p>
                  ) : workouts.map((w) => (
                    <div key={w.id} className="flex items-center justify-between gap-2 p-4">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink">{w.title}</p>
                        <p className="text-xs text-ink-muted">{w.workoutDate} · <Badge variant="neutral">{w.activityType}</Badge></p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-sm font-semibold tabular-nums">{w.durationMinutes} min</span>
                        <button
                          type="button"
                          aria-label={`Delete workout ${w.title}`}
                          onClick={() => void handleDeleteWorkout(w.id)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-subtle hover:text-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                  {workoutCursor && (
                    <div className="flex justify-center p-3">
                      <Button variant="outline" size="sm" onClick={() => void loadMoreWorkouts()}>Load more</Button>
                    </div>
                  )}
                </Card>
              </TabsContent>

              <TabsContent value="weight" className="space-y-4">
                <Card>
                  <CardHeader><CardTitle>Weight Trend (7-day rolling average)</CardTitle></CardHeader>
                  <CardContent>
                    {weights.length === 0 ? (
                      <p className="text-xs text-ink-muted">No weight logs recorded for {activeYear} yet.</p>
                    ) : (
                      <div className="h-[240px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={weights.map((w) => ({ date: w.logDate, wt: Number(toUnit(w.weightGrams).toFixed(1)), avg: w.rolling7DayAvgGrams ? Number(toUnit(w.rolling7DayAvgGrams).toFixed(1)) : null }))}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#DDD5C7" vertical={false} />
                            <XAxis dataKey="date" tick={{ fill: '#696257', fontSize: 11 }} axisLine={false} tickLine={false} />
                            <YAxis tick={{ fill: '#696257', fontSize: 11 }} axisLine={false} tickLine={false} />
                            <Tooltip />
                            <Line type="monotone" dataKey="wt" name={`Weight (${unitLabel})`} stroke="#9BC0AA" strokeWidth={2} />
                            <Line type="monotone" dataKey="avg" name={`7d avg (${unitLabel})`} stroke="#1F4A38" strokeWidth={2.5} connectNulls={false} />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </CardContent>
                </Card>
                {weights.length > 0 && (
                  <Card className="divide-y divide-border">
                    {weights.slice().reverse().map((w) => (
                      <div key={w.id} className="flex items-center justify-between p-4 text-sm">
                        <span className="font-mono text-xs text-ink-muted">{w.logDate}</span>
                        <div className="flex items-center gap-3">
                          <span className="font-medium tabular-nums">{toUnit(w.weightGrams).toFixed(1)} {unitLabel}</span>
                          <button
                            type="button"
                            aria-label={`Delete weight log ${w.logDate}`}
                            onClick={() => void handleDeleteWeight(w.id)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-subtle hover:text-danger"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </Card>
                )}
              </TabsContent>
            </Tabs>
          </>
        )}
      </div>

      <Dialog open={workoutOpen} onOpenChange={setWorkoutOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Log workout</DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => void handleCreateWorkout(e)} className="space-y-4">
            <div>
              <label htmlFor="wo-title" className="mb-1.5 block text-xs font-medium text-ink">Title</label>
              <Input id="wo-title" value={woTitle} onChange={(e) => setWoTitle(e.target.value)} placeholder="e.g., Morning run" required maxLength={140} />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="wo-type" className="mb-1.5 block text-xs font-medium text-ink">Type</label>
                <select id="wo-type" value={woType} onChange={(e) => setWoType(e.target.value)} className="flex h-10 w-full rounded-control border border-border bg-surface px-2.5 text-sm text-ink">
                  <option value="RUNNING">Run</option>
                  <option value="WALKING">Walk</option>
                  <option value="STRENGTH">Strength</option>
                  <option value="CYCLING">Cycling</option>
                  <option value="YOGA">Yoga</option>
                  <option value="SWIMMING">Swimming</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div>
                <label htmlFor="wo-min" className="mb-1.5 block text-xs font-medium text-ink">Minutes</label>
                <Input id="wo-min" type="number" min={1} max={1440} value={woMinutes} onChange={(e) => setWoMinutes(e.target.value)} required />
              </div>
              <div>
                <label htmlFor="wo-date" className="mb-1.5 block text-xs font-medium text-ink">Date</label>
                <Input id="wo-date" type="date" value={woDate} onChange={(e) => setWoDate(e.target.value as LocalDateString)} required />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setWorkoutOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={savingWo || !woTitle.trim()}>{savingWo ? 'Saving…' : 'Save workout'}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={weightOpen} onOpenChange={setWeightOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Log body weight ({unitLabel})</DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => void handleCreateWeight(e)} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="wt-val" className="mb-1.5 block text-xs font-medium text-ink">Weight ({unitLabel})</label>
                <Input id="wt-val" type="number" step="0.1" min={isImperial ? 22 : 10} max={isImperial ? 1100 : 500} value={wtValue} onChange={(e) => setWtValue(e.target.value)} required />
              </div>
              <div>
                <label htmlFor="wt-date" className="mb-1.5 block text-xs font-medium text-ink">Date</label>
                <Input id="wt-date" type="date" value={wtDate} onChange={(e) => setWtDate(e.target.value as LocalDateString)} required />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setWeightOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={savingWt || !wtValue}>{savingWt ? 'Saving…' : 'Save weight'}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
