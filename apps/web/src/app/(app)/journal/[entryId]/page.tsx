'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Pencil, Star, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '@/components/layout/app-shell';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { ErrorState } from '@/components/shared/error-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { journalApi, type JournalEntryDto } from '@/features/journal/api';
import { getApiErrorMessage, getApiErrorRequestId } from '@/lib/api-client';
import { cn, formatReadableDate } from '@/lib/utils';

export default function JournalDetailPage({ params }: { params: Promise<{ entryId: string }> }) {
  const { entryId } = React.use(params);
  const router = useRouter();
  const [entry, setEntry] = React.useState<JournalEntryDto | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);

  const [editing, setEditing] = React.useState(false);
  const [title, setTitle] = React.useState('');
  const [body, setBody] = React.useState('');
  const [isFavorite, setIsFavorite] = React.useState(false);
  const [entryType, setEntryType] = React.useState<JournalEntryDto['entryType']>('JOURNAL');
  const [saving, setSaving] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await journalApi.getOne(entryId);
      setEntry(res);
      setTitle(res.title ?? '');
      setBody(res.bodyMarkdown);
      setIsFavorite(res.isFavorite);
      setEntryType(res.entryType);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [entryId]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const updated = await journalApi.update(entryId, {
        title: title.trim() || null,
        bodyMarkdown: body,
        isFavorite,
        entryType,
      });
      setEntry(updated);
      setEditing(false);
      toast.success('Journal entry updated.');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    try {
      await journalApi.remove(entryId);
      toast.success('Entry deleted.');
      router.replace('/journal');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
      throw err;
    }
  };

  return (
    <AppShell activeYear={entry ? Number(entry.entryDate.slice(0, 4)) : 2027}>
      <div className="mx-auto max-w-[740px] space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button asChild variant="ghost" size="sm">
            <Link href="/journal"><ArrowLeft className="h-3.5 w-3.5" /> Back to Journal</Link>
          </Button>
          {entry && !editing && (
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                <Pencil className="h-3.5 w-3.5" /> Edit
              </Button>
              <Button variant="outline" size="sm" aria-label="Delete entry" onClick={() => setDeleteOpen(true)}>
                <Trash2 className="h-3.5 w-3.5 text-danger" /> Delete
              </Button>
            </div>
          )}
        </div>

        {loading ? (
          <Skeleton className="h-64 rounded-card" />
        ) : error || !entry ? (
          <ErrorState title="Unable to load entry" message={getApiErrorMessage(error)} requestId={getApiErrorRequestId(error)} onRetry={() => void load()} />
        ) : editing ? (
          <Card className="p-6 sm:p-8">
            <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <select
                  aria-label="Entry type"
                  value={entryType}
                  onChange={(e) => setEntryType(e.target.value as JournalEntryDto['entryType'])}
                  className="h-9 rounded-control border border-border bg-surface px-2.5 text-xs text-ink"
                >
                  <option value="JOURNAL">Journal</option>
                  <option value="MEMORY">Memory</option>
                  <option value="GRATITUDE">Gratitude</option>
                  <option value="REFLECTION">Reflection</option>
                </select>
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
                  {isFavorite ? 'Memory' : 'Mark as Memory'}
                </button>
              </div>
              <Input aria-label="Entry title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Optional title..." maxLength={200} />
              <Textarea aria-label="Entry body" value={body} onChange={(e) => setBody(e.target.value)} className="min-h-[240px]" />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => setEditing(false)}>Cancel</Button>
                <Button type="submit" size="sm" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</Button>
              </div>
            </form>
          </Card>
        ) : (
          <Card className="p-6 sm:p-10 space-y-5">
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>{formatReadableDate(entry.entryDate, { includeWeekday: true })}</span>
              <div className="flex items-center gap-2">
                {entry.isFavorite && <Star className="h-4 w-4 fill-accent text-accent" />}
                <Badge variant="neutral">{entry.entryType.toLowerCase()}</Badge>
              </div>
            </div>
            <h1 className="font-display text-3xl font-normal tracking-[-0.02em] text-ink">{entry.title || 'Untitled entry'}</h1>
            <div className="whitespace-pre-line text-base leading-[1.75] text-ink/90">{entry.bodyMarkdown}</div>
          </Card>
        )}
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete journal entry?"
        description="This permanently removes the entry from your archive."
        confirmLabel="Delete"
        destructive
        onConfirm={handleDelete}
      />
    </AppShell>
  );
}
