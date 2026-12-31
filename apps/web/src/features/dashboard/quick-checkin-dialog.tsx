'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn, formatReadableDate } from '@/lib/utils';
import type { LocalDateString } from '@life-tracker/shared-types';

const MOODS = [
  { score: 1, label: 'Low', dot: 'bg-[var(--mood-1)]' },
  { score: 2, label: 'Heavy', dot: 'bg-[var(--mood-2)]' },
  { score: 3, label: 'Steady', dot: 'bg-[var(--mood-3)]' },
  { score: 4, label: 'Good', dot: 'bg-[var(--mood-4)]' },
  { score: 5, label: 'Great', dot: 'bg-[var(--mood-5)]' },
];

export function QuickCheckinDialog({
  open,
  onOpenChange,
  date,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  date: LocalDateString;
  onSave?: (entry: { moodScore: number; highlight: string; note: string }) => Promise<void> | void;
}) {
  const [moodScore, setMoodScore] = React.useState(4);
  const [highlight, setHighlight] = React.useState('');
  const [note, setNote] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await onSave?.({ moodScore, highlight, note });
      setHighlight('');
      setNote('');
      onOpenChange(false);
    } catch {
      // Keep dialog open with user input intact; caller displays error toast.
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!saving) onOpenChange(next); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Daily check-in</DialogTitle>
          <DialogDescription>{formatReadableDate(date, { includeWeekday: true })}</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <span className="mb-2 block text-xs font-medium text-ink">How does today feel?</span>
            <div className="grid grid-cols-5 gap-2">
              {MOODS.map((m) => (
                <button
                  key={m.score}
                  type="button"
                  aria-pressed={moodScore === m.score}
                  onClick={() => setMoodScore(m.score)}
                  className={cn(
                    'flex flex-col items-center gap-1.5 rounded-control border py-2.5 text-[11px] font-medium transition-colors',
                    moodScore === m.score
                      ? 'border-accent bg-accent-soft text-accent-soft-ink'
                      : 'border-border bg-canvas text-ink-secondary hover:text-ink',
                  )}
                >
                  <span className={cn('h-4 w-4 rounded-full border border-ink/10', m.dot)} />
                  <span>{m.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="qc-highlight" className="mb-1.5 block text-xs font-medium text-ink">
              One-line highlight
            </label>
            <Input
              id="qc-highlight"
              value={highlight}
              onChange={(e) => setHighlight(e.target.value)}
              placeholder="What mattered most today?"
              maxLength={280}
            />
          </div>

          <div>
            <label htmlFor="qc-note" className="mb-1.5 block text-xs font-medium text-ink">
              Short reflection <span className="font-normal text-ink-muted">(optional)</span>
            </label>
            <Textarea
              id="qc-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="A short note about today..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? 'Saving…' : 'Save check-in'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
