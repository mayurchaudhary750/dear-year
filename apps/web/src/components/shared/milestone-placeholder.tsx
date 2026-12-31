'use client';

import Link from 'next/link';
import { ArrowLeft, Compass } from 'lucide-react';
import { AppShell } from '@/components/layout/app-shell';
import { EmptyState } from '@/components/shared/empty-state';
import { Button } from '@/components/ui/button';
import { DEFAULT_LAUNCH_YEAR } from '@life-tracker/shared-types';

export function MilestonePlaceholder({
  title,
  description,
  milestone = 'Milestone 2B',
}: {
  title: string;
  description: string;
  milestone?: string;
}) {
  return (
    <AppShell activeYear={DEFAULT_LAUNCH_YEAR}>
      <div className="space-y-6">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.06em] text-ink-muted">
            {milestone}
          </p>
          <h1 className="mt-1 text-[28px] font-semibold tracking-[-0.025em] text-ink">{title}</h1>
        </div>
        <EmptyState
          icon={Compass}
          title={`${title} is scheduled next`}
          description={description}
          action={
            <Button asChild size="sm" variant="outline">
              <Link href="/dashboard">
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Dashboard
              </Link>
            </Button>
          }
        />
      </div>
    </AppShell>
  );
}
