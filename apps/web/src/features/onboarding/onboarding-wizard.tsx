'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  daysInYear,
  DEFAULT_LAUNCH_YEAR,
  ONBOARDING_PRESETS,
  OPTIONAL_MODULES,
  SUPPORTED_CURRENCIES,
  type OnboardingPresetKey,
  type OptionalModuleKey,
  type UnitSystem,
  type WeekStart,
} from '@life-tracker/shared-types';
import {
  onboardingStep1Schema,
  onboardingStep2Schema,
  onboardingStep3Schema,
} from '@life-tracker/validation';
import { toast } from 'sonner';
import { BrandMark } from '@/components/shared/brand-mark';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { authApi } from '@/features/auth/api';
import { useAuth } from '@/features/auth/auth-context';
import { getApiErrorMessage } from '@/lib/api-client';
import { cn, COMMON_TIMEZONES, detectBrowserTimezone } from '@/lib/utils';

const TOTAL_STEPS = 4;
const SUGGESTED_YEARS = [2026, 2027, 2028];
const SUGGESTED_HABITS = [
  'Morning walk outside',
  'Read 20 pages',
  'Evening 3-line journal',
  'Drink 2,500 ml water',
  'Stretch for 10 minutes',
];

export function OnboardingWizard() {
  const router = useRouter();
  const { user, refreshUser } = useAuth();
  const [step, setStep] = React.useState(1);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [saving, setSaving] = React.useState(false);

  // Step 1
  const [displayName, setDisplayName] = React.useState(user?.displayName ?? '');
  const [timezone, setTimezone] = React.useState(user?.preferences?.timezone ?? 'UTC');
  const [weekStartsOn, setWeekStartsOn] = React.useState<WeekStart>(user?.preferences?.weekStartsOn ?? 1);
  const [unitSystem, setUnitSystem] = React.useState<UnitSystem>(user?.preferences?.unitSystem ?? 'METRIC');
  const [defaultCurrency, setDefaultCurrency] = React.useState(user?.preferences?.defaultCurrency ?? 'INR');

  // Step 2
  const [trackingYear, setTrackingYear] = React.useState(user?.preferences?.activeTrackingYear ?? DEFAULT_LAUNCH_YEAR);
  const [intention, setIntention] = React.useState('');

  // Step 3
  const [preset, setPreset] = React.useState<OnboardingPresetKey>('balanced');
  const [enabledModules, setEnabledModules] = React.useState<OptionalModuleKey[]>([
    ...ONBOARDING_PRESETS.balanced.modules,
  ]);

  // Step 4
  const [starterHabits, setStarterHabits] = React.useState<string[]>([
    'Morning walk outside',
    'Evening 3-line journal',
  ]);
  const [customHabit, setCustomHabit] = React.useState('');
  const [firstGoalTitle, setFirstGoalTitle] = React.useState('');

  React.useEffect(() => {
    if (!user?.preferences?.timezone || user.preferences.timezone === 'UTC') {
      setTimezone(detectBrowserTimezone());
    }
  }, [user]);

  const submitOnboarding = async (skipExtras = false) => {
    setSaving(true);
    try {
      await authApi.completeOnboarding({
        displayName: displayName.trim() || user?.displayName || 'Friend',
        timezone,
        weekStartsOn,
        unitSystem,
        defaultCurrency,
        trackingYear,
        intention: intention.trim() || undefined,
        preset,
        enabledModules,
        starterHabits: skipExtras
          ? []
          : starterHabits.map((title) => ({
              title,
              habitType: 'BOOLEAN',
              scheduleKind: 'DAILY',
            })),
        firstGoalTitle: skipExtras ? undefined : firstGoalTitle.trim() || undefined,
      });
      await refreshUser();
      toast.success(`${trackingYear} workspace is ready.`);
      router.replace(`/dashboard?year=${trackingYear}`);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const applyPreset = (key: Exclude<OnboardingPresetKey, 'custom'>) => {
    setPreset(key);
    setEnabledModules([...ONBOARDING_PRESETS[key].modules]);
  };

  const toggleModule = (key: OptionalModuleKey) => {
    setPreset('custom');
    setEnabledModules((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const addCustomHabit = () => {
    const trimmed = customHabit.trim();
    if (!trimmed) return;
    if (starterHabits.length >= 5) {
      toast.info('Add up to 5 starter habits here. You can create more later.');
      return;
    }
    if (!starterHabits.includes(trimmed)) {
      setStarterHabits((prev) => [...prev, trimmed]);
    }
    setCustomHabit('');
  };

  const handleNext = () => {
    setErrors({});
    if (step === 1) {
      const parsed = onboardingStep1Schema.safeParse({
        displayName,
        timezone,
        weekStartsOn,
        unitSystem,
        defaultCurrency,
      });
      if (!parsed.success) {
        const map: Record<string, string> = {};
        parsed.error.issues.forEach((i) => {
          const field = String(i.path[0] ?? 'form');
          map[field] = i.message;
        });
        setErrors(map);
        return;
      }
      setStep(2);
      return;
    }

    if (step === 2) {
      const parsed = onboardingStep2Schema.safeParse({ trackingYear, intention });
      if (!parsed.success) {
        const map: Record<string, string> = {};
        parsed.error.issues.forEach((i) => {
          map[String(i.path[0] ?? 'form')] = i.message;
        });
        setErrors(map);
        return;
      }
      setStep(3);
      return;
    }

    if (step === 3) {
      const parsed = onboardingStep3Schema.safeParse({ preset, enabledModules });
      if (!parsed.success) {
        toast.error('Please review your module selection.');
        return;
      }
      setStep(4);
      return;
    }

    void submitOnboarding(false);
  };

  const timezoneOptions = React.useMemo(() => {
    return COMMON_TIMEZONES.includes(timezone as (typeof COMMON_TIMEZONES)[number])
      ? [...COMMON_TIMEZONES]
      : [timezone, ...COMMON_TIMEZONES];
  }, [timezone]);

  if (user?.onboardingCompletedAt) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-12">
        <Card className="w-full max-w-[460px] p-6 sm:p-8 space-y-4 text-center">
          <div className="flex justify-center">
            <BrandMark year={user.preferences?.activeTrackingYear ?? trackingYear} />
          </div>
          <h1 className="text-xl font-semibold text-ink">Setup already completed</h1>
          <p className="text-sm text-ink-secondary">
            Your workspace is already configured. You can update preferences, modules, and tracking years anytime in Settings.
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            <Button asChild size="sm">
              <Link href="/dashboard">Go to dashboard</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/settings">Open Settings</Link>
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas px-4 py-8 sm:px-6 sm:py-12">
      <div className="mx-auto max-w-[620px]">
        {/* Header */}
        <div className="mb-8 flex items-center justify-between">
          <Link href="/">
            <BrandMark year={trackingYear} />
          </Link>
          <span className="text-xs font-medium text-ink-muted tabular-nums">
            Step {step} of {TOTAL_STEPS}
          </span>
        </div>

        <Progress
          value={(step / TOTAL_STEPS) * 100}
          aria-label={`Onboarding progress: step ${step} of ${TOTAL_STEPS}`}
          className="mb-6 h-1.5"
        />

        <Card className="p-6 sm:p-8 shadow-sheet">
          {step === 1 && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-3xl font-normal tracking-[-0.02em] text-ink">
                  Set up your workspace
                </h1>
                <p className="mt-1.5 text-sm text-ink-secondary">
                  Your timezone anchors every daily log date, even when you travel.
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <label htmlFor="displayName" className="mb-1.5 block text-xs font-medium text-ink">
                    Your name
                  </label>
                  <Input
                    id="displayName"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g., Maya"
                    autoFocus
                    aria-invalid={Boolean(errors.displayName)}
                  />
                  {errors.displayName && (
                    <p className="mt-1 text-xs text-danger">{errors.displayName}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="timezone" className="mb-1.5 block text-xs font-medium text-ink">
                    Timezone (IANA)
                  </label>
                  <select
                    id="timezone"
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="flex h-10 w-full rounded-control border border-border-strong bg-surface px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    {timezoneOptions.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                  {errors.timezone && (
                    <p className="mt-1 text-xs text-danger">{errors.timezone}</p>
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <span className="mb-1.5 block text-xs font-medium text-ink">Week starts</span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {[
                        { label: 'Mon', val: 1 as WeekStart },
                        { label: 'Sun', val: 0 as WeekStart },
                      ].map((opt) => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => setWeekStartsOn(opt.val)}
                          className={cn(
                            'h-10 rounded-control border text-xs font-medium transition-colors',
                            weekStartsOn === opt.val
                              ? 'border-accent bg-accent-soft text-accent-soft-ink'
                              : 'border-border bg-surface text-ink-secondary hover:text-ink',
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="mb-1.5 block text-xs font-medium text-ink">Units</span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {[
                        { label: 'Metric', val: 'METRIC' as UnitSystem },
                        { label: 'Imperial', val: 'IMPERIAL' as UnitSystem },
                      ].map((opt) => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => setUnitSystem(opt.val)}
                          className={cn(
                            'h-10 rounded-control border text-xs font-medium transition-colors',
                            unitSystem === opt.val
                              ? 'border-accent bg-accent-soft text-accent-soft-ink'
                              : 'border-border bg-surface text-ink-secondary hover:text-ink',
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="currency" className="mb-1.5 block text-xs font-medium text-ink">
                      Default currency
                    </label>
                    <select
                      id="currency"
                      value={defaultCurrency}
                      onChange={(e) => setDefaultCurrency(e.target.value)}
                      className="h-10 w-full rounded-control border border-border-strong bg-surface px-3 py-0 text-sm leading-10 text-ink"
                    >
                      {SUPPORTED_CURRENCIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-3xl font-normal tracking-[-0.02em] text-ink">
                  Choose your tracking year
                </h1>
                <p className="mt-1.5 text-sm text-ink-secondary">
                  2027 is the default launch year, but you can track past, present, or leap years anytime.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                {SUGGESTED_YEARS.map((y) => {
                  const len = daysInYear(y);
                  const selected = trackingYear === y;
                  return (
                    <button
                      key={y}
                      type="button"
                      onClick={() => setTrackingYear(y)}
                      className={cn(
                        'rounded-card border p-4 text-left transition-colors',
                        selected
                          ? 'border-accent bg-accent-soft'
                          : 'border-border bg-canvas hover:border-border-strong',
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xl font-semibold text-ink tabular-nums">{y}</span>
                        {y === DEFAULT_LAUNCH_YEAR && <Badge variant="accent">Default</Badge>}
                      </div>
                      <p className="mt-1 text-xs text-ink-secondary tabular-nums">
                        {len} days{len === 366 ? ' · Leap year' : ''}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div>
                <label htmlFor="intention" className="mb-1.5 block text-xs font-medium text-ink">
                  One-sentence intention for {trackingYear}{' '}
                  <span className="font-normal text-ink-muted">(optional)</span>
                </label>
                <Textarea
                  id="intention"
                  value={intention}
                  onChange={(e) => setIntention(e.target.value)}
                  maxLength={280}
                  placeholder="Finish the certification, run 500 km, and read one book a month."
                />
                <p className="mt-1 text-right text-[11px] text-ink-muted tabular-nums">
                  {intention.length} / 280
                </p>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-3xl font-normal tracking-[-0.02em] text-ink">
                  Pick the modules you need
                </h1>
                <p className="mt-1.5 text-sm text-ink-secondary">
                  Toggle anything off anytime — hiding a module never deletes its history.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {(Object.keys(ONBOARDING_PRESETS) as Array<Exclude<OnboardingPresetKey, 'custom'>>).map(
                  (key) => {
                    const p = ONBOARDING_PRESETS[key];
                    const active = preset === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => applyPreset(key)}
                        className={cn(
                          'rounded-control border px-3 py-2.5 text-left transition-colors',
                          active
                            ? 'border-accent bg-accent-soft text-accent-soft-ink'
                            : 'border-border bg-canvas text-ink-secondary hover:text-ink',
                        )}
                      >
                        <p className="text-xs font-semibold">{p.label}</p>
                        <p className="mt-0.5 text-[11px] opacity-80 tabular-nums">
                          {p.modules.length} modules
                        </p>
                      </button>
                    );
                  },
                )}
              </div>

              <div className="divide-y divide-border rounded-card border border-border">
                {OPTIONAL_MODULES.map((mod) => {
                  const checked = enabledModules.includes(mod.key);
                  return (
                    <div
                      key={mod.key}
                      className="flex items-center justify-between gap-4 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-ink">{mod.label}</p>
                        <p className="text-xs text-ink-muted">{mod.description}</p>
                      </div>
                      <Switch
                        checked={checked}
                        onCheckedChange={() => toggleModule(mod.key)}
                        aria-label={`Enable ${mod.label}`}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-3xl font-normal tracking-[-0.02em] text-ink">
                  Start light <span className="italic font-normal text-ink-muted">(optional)</span>
                </h1>
                <p className="mt-1.5 text-sm text-ink-secondary">
                  Add a couple of gentle starter habits and one anchor goal, or skip right to your dashboard.
                </p>
              </div>

              <div className="space-y-3">
                <p className="text-xs font-medium text-ink">
                  Starter habits ({starterHabits.length}/5)
                </p>
                <div className="flex flex-wrap gap-2">
                  {SUGGESTED_HABITS.map((suggestion) => {
                    const selected = starterHabits.includes(suggestion);
                    return (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => {
                          if (selected) {
                            setStarterHabits((prev) => prev.filter((s) => s !== suggestion));
                          } else if (starterHabits.length < 5) {
                            setStarterHabits((prev) => [...prev, suggestion]);
                          } else {
                            toast.info('Up to 5 starter habits during onboarding.');
                          }
                        }}
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                          selected
                            ? 'border-accent bg-accent-soft text-accent-soft-ink'
                            : 'border-border bg-canvas text-ink-secondary hover:text-ink',
                        )}
                      >
                        {selected && <Check className="h-3 w-3" />}
                        {suggestion}
                      </button>
                    );
                  })}
                </div>

                <div className="flex gap-2 pt-1">
                  <Input
                    value={customHabit}
                    onChange={(e) => setCustomHabit(e.target.value)}
                    placeholder="Add a custom daily habit..."
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addCustomHabit();
                      }
                    }}
                  />
                  <Button type="button" variant="outline" onClick={addCustomHabit}>
                    <Plus className="h-4 w-4" />
                    Add
                  </Button>
                </div>

                {starterHabits.length > 0 && (
                  <ul className="divide-y divide-border rounded-control border border-border bg-canvas">
                    {starterHabits.map((h) => (
                      <li key={h} className="flex items-center justify-between px-3 py-2 text-xs">
                        <span className="font-medium text-ink">{h}</span>
                        <button
                          type="button"
                          aria-label={`Remove ${h}`}
                          onClick={() => setStarterHabits((prev) => prev.filter((x) => x !== h))}
                          className="rounded p-1 text-ink-muted hover:text-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <label htmlFor="firstGoal" className="mb-1.5 block text-xs font-medium text-ink">
                  First {trackingYear} goal <span className="font-normal text-ink-muted">(optional)</span>
                </label>
                <Input
                  id="firstGoal"
                  value={firstGoalTitle}
                  onChange={(e) => setFirstGoalTitle(e.target.value)}
                  placeholder="e.g., Read 12 books or run 500 km"
                />
              </div>
            </div>
          )}

          {/* Footer Navigation */}
          <div className="mt-8 flex items-center justify-between border-t border-border pt-5">
            {step > 1 ? (
              <Button type="button" variant="ghost" onClick={() => setStep((s) => s - 1)}>
                <ArrowLeft className="h-4 w-4" />
                Back
              </Button>
            ) : (
              <Button asChild variant="ghost">
                <Link href="/">Cancel</Link>
              </Button>
            )}

            <div className="flex items-center gap-2">
              {step === 4 && (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={saving}
                  onClick={() => void submitOnboarding(true)}
                >
                  Skip for now
                </Button>
              )}
              <Button type="button" onClick={handleNext} disabled={saving}>
                {step < TOTAL_STEPS ? (
                  <>
                    Continue
                    <ArrowRight className="h-4 w-4" />
                  </>
                ) : (
                  <>
                    {saving ? 'Saving...' : `Enter ${trackingYear} Dashboard`}
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </Button>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
