'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Star } from 'lucide-react';
import { toast } from 'sonner';
import { getTodayInTimezone, isValidLocalDate, type LocalDateString } from '@life-tracker/shared-types';
import { AppShell } from '@/components/layout/app-shell';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/features/auth/auth-context';
import { journalApi } from '@/features/journal/api';
import { getApiErrorMessage } from '@/lib/api-client';
import { cn } from '@/lib/utils';

export default function NewJournalEntryPage() {
  const router = useRouter();
  const { user } = useAuth();
  const todayLocal = getTodayInTimezone(user?.preferences?.timezone ?? 'UTC');
  const [title, setTitle] = React.useState('');
  const [entryDate, setEntryDate] = React.useState<LocalDateString>(todayLocal);
  const [body, setBody] = React.useState('');
  const [isFavorite, setIsFavorite] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const wordCount = body.trim() ? body.trim().split(/\s+/).length : 0;

  const parsedYear = Number(entryDate.slice(0, 4));
  const shellYear =
    Number.isInteger(parsedYear) && parsedYear >= 2000 && parsedYear <= 2100
      ? parsedYear
      : (user?.preferences?.activeTrackingYear ?? 2027);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidLocalDate(entryDate)) {
      toast.error('Please enter a valid date.');
      return;
    }
    setSaving(true);
    try {
      const created = await journalApi.create({
        entryDate,
        title: title.trim() || null,
        bodyMarkdown: body,
        isFavorite,
      });
      toast.success('Journal entry saved.');
      router.replace(`/journal/${created.id}`);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell activeYear={shellYear}>
      <div className="mx-auto max-w-[740px] space-y-6">
        <div className="flex items-center justify-between">
          <Button asChild variant="ghost" size="sm">
            <Link href="/journal"><ArrowLeft className="h-3.5 w-3.5" /> Back</Link>
          </Button>
          <span className="text-xs text-ink-muted tabular-nums">{wordCount} words</span>
        </div>

        <Card className="p-6 sm:p-8">
          <form onSubmit={(e) => void handleSave(e)} className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Input
                type="date"
                aria-label="Entry date"
                required
                min="2000-01-01"
                max="2100-12-31"
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value as LocalDateString)}
                className="w-auto font-mono text-xs"
              />
              <button
                type="button"
                aria-pressed={isFavorite}
                onClick={() => setIsFavorite((f) => !f)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium',
                  isFavorite ? 'border-accent bg-accent-soft text-accent-soft-ink' : 'border-border bg-canvas text-ink-secondary',
                )}
              >
                <Star className={cn('h-3.5 w-3.5', isFavorite && 'fill-accent text-accent')} />
                {isFavorite ? 'Memory' : 'Save as Memory'}
              </button>
            </div>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Optional title..."
              className="rounded-none border-0 border-b border-border px-0 font-display text-2xl font-normal focus-visible:ring-0"
            />
            <Textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write your note..."
              className="min-h-[260px] resize-none border-0 px-0 text-base leading-[1.7] focus-visible:ring-0"
            />
            <div className="flex justify-end border-t border-border pt-4">
              <Button type="submit" size="sm" disabled={saving}>
                {saving ? 'Saving...' : 'Save entry'}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </AppShell>
  );
}
