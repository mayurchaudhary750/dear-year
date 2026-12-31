'use client';

import * as React from 'react';
import Link from 'next/link';
import { Download, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { OPTIONAL_MODULES, SUPPORTED_CURRENCIES, type OptionalModuleKey } from '@life-tracker/shared-types';
import { AppShell } from '@/components/layout/app-shell';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { authApi, type ActiveSession } from '@/features/auth/api';
import { useAuth } from '@/features/auth/auth-context';
import { settingsApi, type ExportJobDto, type TrackingYearDto } from '@/features/settings/api';
import { getApiErrorMessage } from '@/lib/api-client';
import { COMMON_TIMEZONES } from '@/lib/utils';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || '/api/v1';

export default function SettingsPage() {
  const { user, refreshUser, clearAuth } = useAuth();
  const [displayName, setDisplayName] = React.useState(user?.displayName ?? '');
  const [timezone, setTimezone] = React.useState(user?.preferences?.timezone ?? 'UTC');
  const [currency, setCurrency] = React.useState(user?.preferences?.defaultCurrency ?? 'INR');
  const [feb29Policy, setFeb29Policy] = React.useState<'FEB_28' | 'MAR_01'>(user?.preferences?.feb29RecurrencePolicy ?? 'FEB_28');
  const [years, setYears] = React.useState<TrackingYearDto[]>([]);
  const [newYearValue, setNewYearValue] = React.useState(String((user?.preferences?.activeTrackingYear ?? 2027) + 1));
  const [savingYear, setSavingYear] = React.useState(false);
  const [modules, setModules] = React.useState<Array<{ moduleKey: OptionalModuleKey; isEnabled: boolean }>>([]);
  const [sessions, setSessions] = React.useState<ActiveSession[]>([]);
  const [exportsList, setExportsList] = React.useState<ExportJobDto[]>([]);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deletePassword, setDeletePassword] = React.useState('');
  const [savingProfile, setSavingProfile] = React.useState(false);
  const [savingPrefs, setSavingPrefs] = React.useState(false);
  const [exportingFormat, setExportingFormat] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    void Promise.allSettled([
      settingsApi.listYears(),
      settingsApi.listModules(),
      authApi.listSessions(),
      settingsApi.listExports(),
    ]).then(([yRes, mRes, sRes, eRes]) => {
      if (!active) return;
      if (yRes.status === 'fulfilled') setYears(yRes.value);
      if (mRes.status === 'fulfilled') setModules(mRes.value);
      if (sRes.status === 'fulfilled') setSessions(sRes.value);
      if (eRes.status === 'fulfilled') setExportsList(eRes.value);
      const firstErr = [yRes, mRes, sRes, eRes].find((r) => r.status === 'rejected');
      if (firstErr && firstErr.status === 'rejected') {
        setLoadError(getApiErrorMessage(firstErr.reason));
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const saveProfile = async () => {
    if (savingProfile) return;
    setSavingProfile(true);
    try {
      await authApi.updateProfile({ displayName });
      await refreshUser(true);
      toast.success('Profile updated.');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSavingProfile(false);
    }
  };

  const savePreferences = async () => {
    if (savingPrefs) return;
    setSavingPrefs(true);
    try {
      await authApi.updatePreferences({ timezone, defaultCurrency: currency, feb29RecurrencePolicy: feb29Policy });
      await refreshUser(true);
      toast.success('Preferences saved.');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleCreateYear = async (e: React.FormEvent) => {
    e.preventDefault();
    const yr = Number(newYearValue);
    if (!Number.isInteger(yr) || yr < 2000 || yr > 2100) {
      toast.error('Enter a valid year between 2000 and 2100.');
      return;
    }
    setSavingYear(true);
    try {
      await settingsApi.createYear({ year: yr, status: 'ACTIVE' });
      setYears(await settingsApi.listYears());
      toast.success(`Tracking year ${yr} added.`);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSavingYear(false);
    }
  };

  const handleToggleYearStatus = async (y: TrackingYearDto) => {
    const nextStatus = y.status === 'ARCHIVED' ? 'ACTIVE' : 'ARCHIVED';
    try {
      await settingsApi.updateYear(y.year, { status: nextStatus });
      setYears(await settingsApi.listYears());
      toast.success(`${y.year} is now ${nextStatus.toLowerCase()}.`);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const toggleModule = async (key: OptionalModuleKey, nextEnabled: boolean) => {
    try {
      await settingsApi.updateModules([{ moduleKey: key, isEnabled: nextEnabled }]);
      setModules((prev) =>
        prev.some((m) => m.moduleKey === key)
          ? prev.map((m) => (m.moduleKey === key ? { ...m, isEnabled: nextEnabled } : m))
          : [...prev, { moduleKey: key, isEnabled: nextEnabled }],
      );
      toast.success('Module preference updated.');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const triggerExport = async (format: 'JSON' | 'CSV_ZIP' | 'FULL_ZIP') => {
    if (exportingFormat) return;
    setExportingFormat(format);
    try {
      const job = await settingsApi.requestExport(format);
      setExportsList((prev) => [job, ...prev]);
      toast.success(`${format} export ready.`);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setExportingFormat(null);
    }
  };

  const confirmDelete = async () => {
    try {
      await authApi.deleteAccount(deletePassword);
      // Perform hard navigation before clearing React auth state so RequireAuth cannot race us to /login.
      window.location.replace('/');
      clearAuth();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
      throw err;
    }
  };

  return (
    <AppShell activeYear={user?.preferences?.activeTrackingYear ?? 2027}>
      <div className="space-y-6">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.06em] text-ink-muted">Settings</p>
          <h1 className="mt-1 font-display text-[32px] font-normal tracking-[-0.025em] text-ink sm:text-[38px]">Account, Preferences &amp; Data</h1>
          {loadError && (
            <p role="alert" className="mt-2 rounded-control border border-danger/30 bg-danger-soft px-3 py-2 text-xs text-danger-soft-ink">
              Some settings could not be loaded: {loadError}
            </p>
          )}
        </div>

        <Tabs defaultValue="profile" className="space-y-4">
          <TabsList className="flex w-full justify-start overflow-x-auto flex-nowrap">
            <TabsTrigger value="profile" className="shrink-0 whitespace-nowrap">Profile</TabsTrigger>
            <TabsTrigger value="preferences" className="shrink-0 whitespace-nowrap">Preferences</TabsTrigger>
            <TabsTrigger value="years" className="shrink-0 whitespace-nowrap">Tracking Years</TabsTrigger>
            <TabsTrigger value="modules" className="shrink-0 whitespace-nowrap">Modules</TabsTrigger>
            <TabsTrigger value="security" className="shrink-0 whitespace-nowrap">Security</TabsTrigger>
            <TabsTrigger value="data" className="shrink-0 whitespace-nowrap">Data &amp; Exports</TabsTrigger>
          </TabsList>

          <TabsContent value="profile">
            <Card className="max-w-2xl p-6 space-y-4">
              <div>
                <label htmlFor="settings-display-name" className="mb-1.5 block text-xs font-medium text-ink">
                  Display name
                </label>
                <Input id="settings-display-name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                {!user?.onboardingCompletedAt ? (
                  <Button asChild variant="outline" size="sm"><Link href="/onboarding">Complete Setup Wizard</Link></Button>
                ) : <span />}
                <Button size="sm" disabled={savingProfile || !displayName.trim()} onClick={() => void saveProfile()}>{savingProfile ? 'Saving…' : 'Save changes'}</Button>
              </div>
            </Card>
          </TabsContent>

          <TabsContent value="preferences">
            <Card className="max-w-2xl p-6 space-y-4">
              <div>
                <label htmlFor="settings-timezone" className="mb-1.5 block text-xs font-medium text-ink">
                  Timezone
                </label>
                <select id="settings-timezone" value={timezone} onChange={(e) => setTimezone(e.target.value)} className="flex h-10 w-full rounded-control border border-border-strong bg-surface px-3 text-sm">
                  {((COMMON_TIMEZONES as readonly string[]).includes(timezone) ? COMMON_TIMEZONES : [timezone, ...COMMON_TIMEZONES]).map((tz) => (
                    <option key={tz} value={tz}>{tz}</option>
                  ))}
                </select>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="settings-currency" className="mb-1.5 block text-xs font-medium text-ink">
                    Default currency
                  </label>
                  <select id="settings-currency" value={currency} onChange={(e) => setCurrency(e.target.value)} className="flex h-10 w-full rounded-control border border-border-strong bg-surface px-3 text-sm">
                    {SUPPORTED_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="settings-feb29" className="mb-1.5 block text-xs font-medium text-ink">
                    Feb 29 recurrence
                  </label>
                  <select id="settings-feb29" value={feb29Policy} onChange={(e) => setFeb29Policy(e.target.value as 'FEB_28' | 'MAR_01')} className="flex h-10 w-full rounded-control border border-border-strong bg-surface px-3 text-sm">
                    <option value="FEB_28">Observe on Feb 28</option>
                    <option value="MAR_01">Observe on Mar 1</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end"><Button size="sm" disabled={savingPrefs} onClick={() => void savePreferences()}>{savingPrefs ? 'Saving…' : 'Save preferences'}</Button></div>
            </Card>
          </TabsContent>

          <TabsContent value="years" className="space-y-4">
            <Card className="max-w-2xl p-5">
              <form onSubmit={(e) => void handleCreateYear(e)} className="flex flex-wrap items-end gap-3">
                <div className="flex-1 min-w-[140px]">
                  <label htmlFor="sy-year" className="mb-1.5 block text-xs font-medium text-ink">Add tracking year</label>
                  <Input id="sy-year" type="number" min={2000} max={2100} value={newYearValue} onChange={(e) => setNewYearValue(e.target.value)} required />
                </div>
                <Button type="submit" size="sm" disabled={savingYear}>{savingYear ? 'Adding…' : 'Create year'}</Button>
              </form>
            </Card>
            <Card className="max-w-2xl divide-y divide-border">
              {years.map((y) => (
                <div key={y.id} className="flex flex-wrap items-center justify-between gap-2 p-4">
                  <span className="font-semibold tabular-nums">{y.year} · {y.daysInYear} days</span>
                  <div className="flex items-center gap-2">
                    <Badge variant={y.isDefault ? 'accent' : 'neutral'}>{y.status}</Badge>
                    <Button variant="outline" size="sm" onClick={() => void handleToggleYearStatus(y)}>
                      {y.status === 'ARCHIVED' ? 'Reopen' : 'Archive'}
                    </Button>
                  </div>
                </div>
              ))}
            </Card>
          </TabsContent>

          <TabsContent value="modules">
            <Card className="max-w-2xl divide-y divide-border">
              {OPTIONAL_MODULES.map((m) => {
                const state = modules.find((x) => x.moduleKey === m.key)?.isEnabled ?? m.defaultEnabled;
                return (
                  <div key={m.key} className="flex items-center justify-between gap-4 p-4">
                    <div>
                      <p className="text-sm font-medium text-ink">{m.label}</p>
                      <p className="text-xs text-ink-muted">{m.description}</p>
                    </div>
                    <Switch aria-label={`Enable ${m.label}`} checked={state} onCheckedChange={(v) => void toggleModule(m.key, v)} />
                  </div>
                );
              })}
            </Card>
          </TabsContent>

          <TabsContent value="security" className="space-y-4">
            <Card className="max-w-2xl p-6 space-y-3">
              <h2 className="text-sm font-semibold text-ink">Active Sessions ({sessions.length})</h2>
              {sessions.map((s) => (
                <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border bg-canvas p-3 text-xs">
                  <span className="min-w-0 break-all">{s.userAgent || 'Browser session'}</span>
                  {s.isCurrent ? (
                    <Badge variant="accent">Current</Badge>
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        void authApi
                          .revokeSession(s.id)
                          .then(() => setSessions((p) => p.filter((x) => x.id !== s.id)))
                          .catch((err) => toast.error(getApiErrorMessage(err)));
                      }}
                    >
                      Revoke
                    </Button>
                  )}
                </div>
              ))}
            </Card>

            <Card className="max-w-2xl border-danger/30 p-6 space-y-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-danger-soft-ink">
                <ShieldAlert className="h-4 w-4" /> Delete Account
              </h2>
              <Input
                type="password"
                aria-label="Current password to confirm account deletion"
                autoComplete="current-password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                placeholder="Confirm current password"
              />
              <Button variant="destructive" size="sm" disabled={!deletePassword} onClick={() => setDeleteOpen(true)}>
                Delete account
              </Button>
            </Card>
          </TabsContent>

          <TabsContent value="data">
            <Card className="max-w-2xl p-6 space-y-4">
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" disabled={Boolean(exportingFormat)} onClick={() => void triggerExport('JSON')}><Download className="h-4 w-4" /> Export JSON</Button>
                <Button variant="outline" size="sm" disabled={Boolean(exportingFormat)} onClick={() => void triggerExport('CSV_ZIP')}><Download className="h-4 w-4" /> Export CSV ZIP</Button>
                <Button variant="outline" size="sm" disabled={Boolean(exportingFormat)} onClick={() => void triggerExport('FULL_ZIP')}><Download className="h-4 w-4" /> Full Archive ZIP</Button>
              </div>
              <div className="divide-y divide-border">
                {exportsList.map((e) => {
                  const expired = Boolean(e.expiresAt && new Date(e.expiresAt).getTime() <= Date.now());
                  return (
                    <div key={e.id} className="flex items-center justify-between py-2.5 text-xs">
                      <span>{e.format} · {expired ? 'EXPIRED' : e.status}</span>
                      {e.status === 'COMPLETED' && !expired && (
                        <a href={`${API_BASE}/exports/${e.id}/download`} className="font-medium text-accent hover:underline">
                          Download
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Permanently delete your account?"
        description="This immediately revokes all sessions and share links and deletes all records and stored media."
        confirmLabel="Delete permanently"
        destructive
        onConfirm={confirmDelete}
      />
    </AppShell>
  );
}
