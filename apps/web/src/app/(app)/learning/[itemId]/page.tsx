'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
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
import { learningApi, type LearningItemDto } from '@/features/learning/api';
import { getApiErrorMessage, getApiErrorRequestId } from '@/lib/api-client';

const ITEM_STATUSES = ['PLANNED', 'IN_PROGRESS', 'COMPLETED', 'PAUSED', 'DROPPED'] as const;

export default function LearningDetailPage({ params }: { params: Promise<{ itemId: string }> }) {
  const { itemId } = React.use(params);
  const router = useRouter();
  const { user } = useAuth();
  const activeYear = user?.preferences?.activeTrackingYear ?? 2027;
  const [item, setItem] = React.useState<LearningItemDto | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);

  const [editing, setEditing] = React.useState(false);
  const [title, setTitle] = React.useState('');
  const [author, setAuthor] = React.useState('');
  const [status, setStatus] = React.useState<LearningItemDto['status']>('PLANNED');
  const [progressCurrent, setProgressCurrent] = React.useState('0');
  const [progressTotal, setProgressTotal] = React.useState('');
  const [savingItem, setSavingItem] = React.useState(false);

  const [newNote, setNewNote] = React.useState('');
  const [savingNote, setSavingNote] = React.useState(false);
  const [editingNoteId, setEditingNoteId] = React.useState<string | null>(null);
  const [editingNoteBody, setEditingNoteBody] = React.useState('');
  const [deleteOpen, setDeleteOpen] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await learningApi.getItem(itemId);
      setItem(res);
      setTitle(res.title);
      setAuthor(res.authorOrSource ?? '');
      setStatus(res.status);
      setProgressCurrent(String(res.progressCurrent));
      setProgressTotal(res.progressTotal != null ? String(res.progressTotal) : '');
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [itemId]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || savingItem) return;
    setSavingItem(true);
    try {
      const updated = await learningApi.updateItem(itemId, {
        title: title.trim(),
        authorOrSource: author.trim() || null,
        status,
        progressCurrent: Math.max(0, Number(progressCurrent) || 0),
        progressTotal: progressTotal.trim() ? Math.max(1, Number(progressTotal)) : null,
      });
      setItem((prev) => ({ ...updated, notes: prev?.notes ?? updated.notes }));
      setEditing(false);
      toast.success('Learning item updated.');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSavingItem(false);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNote.trim() || savingNote) return;
    setSavingNote(true);
    try {
      await learningApi.addNote(itemId, newNote.trim());
      setNewNote('');
      await load();
      toast.success('Note added.');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSavingNote(false);
    }
  };

  const handleUpdateNote = async (noteId: string) => {
    if (!editingNoteBody.trim() || savingNote) return;
    setSavingNote(true);
    try {
      await learningApi.updateNote(itemId, noteId, editingNoteBody.trim());
      setEditingNoteId(null);
      await load();
      toast.success('Note updated.');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSavingNote(false);
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    try {
      await learningApi.deleteNote(itemId, noteId);
      await load();
      toast.success('Note deleted.');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleDeleteItem = async () => {
    try {
      await learningApi.deleteItem(itemId);
      toast.success('Learning item deleted.');
      router.replace('/learning');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
      throw err;
    }
  };

  const pct = item?.progressTotal ? Math.min(100, Math.round((item.progressCurrent / item.progressTotal) * 100)) : 0;

  return (
    <AppShell activeYear={activeYear}>
      <div className="mx-auto max-w-[760px] space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button asChild variant="ghost" size="sm">
            <Link href="/learning"><ArrowLeft className="h-3.5 w-3.5" /> Back to Learning</Link>
          </Button>
          {item && (
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setEditing((v) => !v)}>
                <Pencil className="h-3.5 w-3.5" /> Edit
              </Button>
              <Button variant="outline" size="sm" aria-label="Delete item" onClick={() => setDeleteOpen(true)}>
                <Trash2 className="h-3.5 w-3.5 text-danger" /> Delete item
              </Button>
            </div>
          )}
        </div>

        {loading ? (
          <Skeleton className="h-56 rounded-card" />
        ) : error || !item ? (
          <ErrorState title="Unable to load item" message={getApiErrorMessage(error)} requestId={getApiErrorRequestId(error)} onRetry={() => void load()} />
        ) : (
          <>
            {editing ? (
              <Card className="p-6">
                <form onSubmit={(e) => void handleSaveItem(e)} className="space-y-4">
                  <Input aria-label="Item title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} required />
                  <Input aria-label="Author or source" value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Author or source" maxLength={140} />
                  <div className="grid gap-3 sm:grid-cols-3">
                    <select
                      aria-label="Item status"
                      value={status}
                      onChange={(e) => setStatus(e.target.value as LearningItemDto['status'])}
                      className="h-10 rounded-control border border-border-strong bg-surface px-3 text-sm text-ink"
                    >
                      {ITEM_STATUSES.map((s) => (
                        <option key={s} value={s}>{s.replace('_', ' ')}</option>
                      ))}
                    </select>
                    <Input aria-label="Current progress" type="number" min={0} value={progressCurrent} onChange={(e) => setProgressCurrent(e.target.value)} placeholder="Current" />
                    <Input aria-label="Total progress" type="number" min={1} value={progressTotal} onChange={(e) => setProgressTotal(e.target.value)} placeholder="Total" />
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" size="sm" disabled={savingItem} onClick={() => setEditing(false)}>Cancel</Button>
                    <Button type="submit" size="sm" disabled={savingItem || !title.trim()}>{savingItem ? 'Saving…' : 'Save changes'}</Button>
                  </div>
                </form>
              </Card>
            ) : (
              <Card className="p-6 space-y-4">
                <div className="flex flex-wrap gap-2">
                  <Badge variant="neutral">{item.itemType.toLowerCase()}</Badge>
                  <Badge variant={item.status === 'COMPLETED' ? 'accent' : 'neutral'}>{item.status.toLowerCase().replace('_', ' ')}</Badge>
                </div>
                <h1 className="font-display text-3xl font-normal tracking-[-0.02em] text-ink">{item.title}</h1>
                {item.authorOrSource && <p className="text-sm text-ink-secondary">{item.authorOrSource}</p>}
                <Progress value={pct} aria-label={`${item.title} progress`} className="h-2" />
              </Card>
            )}
            <Card>
              <CardHeader><CardTitle>Notes</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <form onSubmit={(e) => void handleAddNote(e)} className="space-y-2">
                  <Textarea
                    aria-label="New reading note"
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                    placeholder="Capture a key takeaway or quote..."
                  />
                  <div className="flex justify-end">
                    <Button type="submit" size="sm" disabled={savingNote || !newNote.trim()}>
                      <Plus className="h-3.5 w-3.5" /> {savingNote ? 'Saving…' : 'Add note'}
                    </Button>
                  </div>
                </form>

                {!item.notes?.length ? (
                  <p className="text-xs text-ink-muted">No notes captured yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {item.notes.map((n) => (
                      <div key={n.id} className="rounded-control border border-border bg-canvas p-3 space-y-2">
                        {editingNoteId === n.id ? (
                          <>
                            <Textarea
                              aria-label="Edit note"
                              value={editingNoteBody}
                              onChange={(e) => setEditingNoteBody(e.target.value)}
                            />
                            <div className="flex justify-end gap-2">
                              <Button variant="outline" size="sm" disabled={savingNote} onClick={() => setEditingNoteId(null)}>Cancel</Button>
                              <Button size="sm" disabled={savingNote || !editingNoteBody.trim()} onClick={() => void handleUpdateNote(n.id)}>Save</Button>
                            </div>
                          </>
                        ) : (
                          <div className="flex items-start justify-between gap-3">
                            <p className="whitespace-pre-line text-sm text-ink-secondary">{n.bodyMarkdown}</p>
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                aria-label="Edit note"
                                onClick={() => {
                                  setEditingNoteId(n.id);
                                  setEditingNoteBody(n.bodyMarkdown);
                                }}
                                className="rounded-full p-1 text-ink-muted hover:bg-subtle hover:text-ink"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label="Delete note"
                                onClick={() => void handleDeleteNote(n.id)}
                                className="rounded-full p-1 text-ink-muted hover:bg-subtle hover:text-danger"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete learning item?"
        description="This permanently removes the item and its notes."
        confirmLabel="Delete"
        destructive
        onConfirm={handleDeleteItem}
      />
    </AppShell>
  );
}
