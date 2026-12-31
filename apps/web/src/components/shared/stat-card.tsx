import type { LucideIcon } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

export function StatCard({
  label,
  value,
  sublabel,
  icon: Icon,
  loading = false,
  className,
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  icon?: LucideIcon;
  loading?: boolean;
  className?: string;
}) {
  return (
    <Card className={cn('p-5', className)}>
      <div className="flex items-start justify-between gap-2">
        <span className="font-mono text-[10.5px] font-medium uppercase tracking-[0.06em] text-ink-muted">
          {label}
        </span>
        {Icon && (
          <Icon className="h-3.5 w-3.5 shrink-0 text-accent" strokeWidth={1.7} />
        )}
      </div>
      {loading ? (
        <>
          <Skeleton className="mt-3 h-8 w-20" />
          <Skeleton className="mt-2 h-3 w-32" />
        </>
      ) : (
        <>
          <p className="mt-2 font-display text-[34px] font-normal leading-none tracking-[-0.025em] text-ink tabular-nums">
            {value}
          </p>
          {sublabel && <p className="mt-1.5 text-xs text-ink-muted">{sublabel}</p>}
        </>
      )}
    </Card>
  );
}
