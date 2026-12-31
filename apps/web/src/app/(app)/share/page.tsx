'use client';

import * as React from 'react';
import { Copy, Download, Link2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '@/components/layout/app-shell';
import { ErrorState } from '@/components/shared/error-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/features/auth/auth-context';
import { sharingApi, type ShareLinkDto, type SharePreviewInput } from '@/features/sharing/api';
import { exportShareCardPng } from '@/features/sharing/card-export';
import type { ShareCardSnapshotModel } from '@/features/sharing/card-svg-renderer';
import { ShareCardPoster } from '@/features/sharing/share-card-poster';
import { getApiErrorMessage, getApiErrorRequestId } from '@/lib/api-client';
import { cn } from '@/lib/utils';

const CARD_TYPES: Array<{ key: SharePreviewInput['cardType']; label: string }> = [
  { key: 'STARTER_PACK', label: 'Starter Pack' },
  { key: 'DAILY', label: 'Daily Achievement' },
  { key: 'WEEKLY', label: 'Weekly Progress' },
  { key: 'MONTHLY', label: 'Monthly Report' },
  { key: 'YEAR_IN_PIXELS', label: 'Year-in-Pixels' },
  { key: 'GOAL_COMPLETION', label: 'Goal Completion' },
  { key: 'WRAPPED', label: 'Year Wrapped' },
];

export default function ShareStudioPage() {
  const { user } = useAuth();
  const activeYear = user?.preferences?.activeTrackingYear ?? 2027;
  const [cardType, setCardType] = React.useState<SharePreviewInput['cardType']>('STARTER_PACK');
  const [format, setFormat] = React.useState<SharePreviewInput['format']>('STORY_9_16');
  const [expiresInDays, setExpiresInDays] = React.useState<number>(30);
  const [privacy, setPrivacy] = React.useState({
    showDisplayName: false,
    showExactCounts: true,
    showReflection: false,
    showFinance: false,
  });
  const [preview, setPreview] = React.useState<ShareCardSnapshotModel | null>(null);
  const [loadingPreview, setLoadingPreview] = React.useState(true);
  const [previewError, setPreviewError] = React.useState<unknown>(null);
  const [exporting, setExporting] = React.useState(false);
  const [links, setLinks] = React.useState<ShareLinkDto[]>([]);
  const [linksError, setLinksError] = React.useState<unknown>(null);
  const [createdUrl, setCreatedUrl] = React.useState<string | null>(null);
  const previewReqIdRef = React.useRef(0);

  const loadLinks = React.useCallback(async () => {
    setLinksError(null);
    try {
      setLinks(await sharingApi.listLinks());
    } catch (err) {
      setLinksError(err);
    }
  }, []);

  const loadPreview = React.useCallback(async () => {
    const reqId = ++previewReqIdRef.current;
    setLoadingPreview(true);
    setPreviewError(null);
    try {
      const res = await sharingApi.preview({ cardType, format, trackingYear: activeYear, privacy });
      if (reqId !== previewReqIdRef.current) return;
      setPreview(res as unknown as ShareCardSnapshotModel);
    } catch (err) {
      if (reqId !== previewReqIdRef.current) return;
      setPreviewError(err);
      setPreview(null);
    } finally {
      if (reqId === previewReqIdRef.current) setLoadingPreview(false);
    }
  }, [cardType, format, activeYear, privacy]);

  React.useEffect(() => {
    void loadLinks();
  }, [loadLinks]);

  React.useEffect(() => {
    void loadPreview();
  }, [loadPreview]);

  const handleDownloadPng = async () => {
    if (!preview) return;
    setExporting(true);
    try {
      const suffix = format === 'STORY_9_16' ? '1080x1920' : '1080x1080';
      await exportShareCardPng(
        preview,
        format,
        `life-tracker-${activeYear}-${cardType.toLowerCase()}-${suffix}.png`,
      );
      toast.success(`Downloaded PNG (${suffix}).`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to export PNG.');
    } finally {
      setExporting(false);
    }
  };

  const handleCreateLink = async () => {
    try {
      const res = await sharingApi.createLink({
        cardType,
        format,
        trackingYear: activeYear,
        privacy,
        expiresInDays,
      });
      setCreatedUrl(res.url);
      toast.success('Share link created. Copy it now (shown once).');
      await loadLinks();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleRevoke = async (id: string) => {
    try {
      await sharingApi.revokeLink(id);
      toast.success('Share link revoked immediately.');
      await loadLinks();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <AppShell activeYear={activeYear}>
      <div className="space-y-6">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.06em] text-ink-muted">Share Studio</p>
          <h1 className="mt-1 font-display text-[32px] font-normal tracking-[-0.025em] text-ink sm:text-[38px]">
            Share Cards
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Built from your saved data. Finance and body weight stay hidden unless you turn them on.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="order-2 p-5 space-y-5 lg:order-1 lg:col-span-5">
            <div>
              <p className="mb-2 text-xs font-semibold text-ink">Template</p>
              <div className="grid gap-1.5">
                {CARD_TYPES.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setCardType(t.key)}
                    className={cn(
                      'rounded-control border px-3 py-2 text-left text-xs font-medium transition-colors',
                      cardType === t.key
                        ? 'border-accent bg-accent-soft text-accent-soft-ink'
                        : 'border-border bg-canvas text-ink-secondary hover:text-ink',
                    )}
                  >
                    {t.key === 'STARTER_PACK' ? `${activeYear} ${t.label}` : t.key === 'WRAPPED' ? `${activeYear} Wrapped` : t.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold text-ink">Format</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setFormat('STORY_9_16')}
                  className={cn(
                    'rounded-control border py-2 text-xs font-medium',
                    format === 'STORY_9_16' ? 'border-accent bg-accent-soft text-accent-soft-ink' : 'border-border bg-canvas text-ink-secondary',
                  )}
                >
                  Story · 1080×1920
                </button>
                <button
                  type="button"
                  onClick={() => setFormat('SQUARE_1_1')}
                  className={cn(
                    'rounded-control border py-2 text-xs font-medium',
                    format === 'SQUARE_1_1' ? 'border-accent bg-accent-soft text-accent-soft-ink' : 'border-border bg-canvas text-ink-secondary',
                  )}
                >
                  Square · 1080×1080
                </button>
              </div>
            </div>

            <div className="space-y-3 border-t border-border pt-4">
              <p className="text-xs font-semibold text-ink">Privacy Controls</p>
              {([
                ['showDisplayName', 'Show display name'],
                ['showExactCounts', 'Show exact counts'],
                ['showReflection', 'Show reflection snippet'],
                ['showFinance', 'Include finance %'],
              ] as const).map(([key, label]) => (
                <label key={key} className="flex items-center justify-between text-xs text-ink-secondary">
                  {label}
                  <Switch
                    aria-label={label}
                    checked={privacy[key]}
                    onCheckedChange={(v) => setPrivacy((p) => ({ ...p, [key]: v }))}
                  />
                </label>
              ))}
            </div>

            <div className="space-y-2 border-t border-border pt-4">
              <Button className="w-full" disabled={!preview || exporting} onClick={() => void handleDownloadPng()}>
                <Download className="h-4 w-4" />
                {exporting ? 'Exporting PNG...' : 'Download PNG'}
              </Button>
              <div className="flex gap-2">
                <select
                  aria-label="Share link expiration"
                  value={expiresInDays}
                  onChange={(e) => setExpiresInDays(Number(e.target.value))}
                  className="h-9 shrink-0 rounded-control border border-border-strong bg-surface px-3 pr-7 text-xs"
                >
                  <option value={7}>Expires 7d</option>
                  <option value={30}>Expires 30d</option>
                  <option value={90}>Expires 90d</option>
                </select>
                <Button variant="outline" size="sm" className="flex-1" disabled={!preview} onClick={() => void handleCreateLink()}>
                  <Link2 className="h-4 w-4" /> Create share URL
                </Button>
              </div>
            </div>

            {createdUrl && (
              <div className="rounded-control border border-accent/30 bg-accent-soft p-3 text-xs space-y-2">
                <p className="font-semibold text-accent-soft-ink">Copy now (shown once):</p>
                <p className="break-all font-mono text-[11px]">{createdUrl}</p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    if (!navigator.clipboard?.writeText) {
                      toast.error('Clipboard unavailable. Please copy the URL manually.');
                      return;
                    }
                    void navigator.clipboard
                      .writeText(createdUrl)
                      .then(() => toast.success('Copied share URL.'))
                      .catch(() => toast.error('Could not copy automatically. Please copy the URL manually.'));
                  }}
                >
                  <Copy className="h-3.5 w-3.5" /> Copy URL
                </Button>
              </div>
            )}
          </Card>

          <div className="order-1 space-y-6 lg:order-2 lg:col-span-7">
            <div className="flex min-h-[440px] items-center justify-center rounded-card border border-border bg-subtle/60 p-6">
              {loadingPreview ? (
                <Skeleton className={cn('rounded-[16px]', format === 'STORY_9_16' ? 'h-[480px] w-[270px]' : 'h-[360px] w-[360px]')} />
              ) : previewError || !preview ? (
                <ErrorState
                  title="Unable to render live card preview"
                  message={getApiErrorMessage(previewError)}
                  requestId={getApiErrorRequestId(previewError)}
                  onRetry={() => void loadPreview()}
                />
              ) : (
                <ShareCardPoster snapshot={preview} format={format} />
              )}
            </div>

            <Card className="p-5">
              <h2 className="mb-3 text-sm font-semibold text-ink">Active Public Share Links</h2>
              {linksError ? (
                <ErrorState
                  title="Unable to load share links"
                  message={getApiErrorMessage(linksError)}
                  requestId={getApiErrorRequestId(linksError)}
                  onRetry={() => void loadLinks()}
                />
              ) : links.length === 0 ? (
                <p className="text-xs text-ink-muted">No active share links. Everything stays private.</p>
              ) : (
                <div className="divide-y divide-border">
                  {links.map((l) => (
                    <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                      <div>
                        <span className="font-mono text-ink">{l.tokenPrefix}…</span> · {l.cardType} · {l.viewCount} views
                        {l.revokedAt && <Badge variant="danger" className="ml-2">Revoked</Badge>}
                      </div>
                      {!l.revokedAt && (
                        <Button variant="ghost" size="sm" onClick={() => void handleRevoke(l.id)}>
                          <Trash2 className="h-3.5 w-3.5 text-danger" /> Revoke
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
