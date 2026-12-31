import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[10.5px] font-medium tracking-[0.02em] border',
  {
    variants: {
      variant: {
        neutral: 'border-border bg-subtle/80 text-ink-secondary',
        accent: 'border-transparent bg-accent-soft text-accent-soft-ink',
        ribbon: 'border-transparent bg-ribbon-soft text-ribbon-ink',
        info: 'border-transparent bg-info-soft text-info-soft-ink',
        warning: 'border-transparent bg-warning-soft text-warning-soft-ink',
        danger: 'border-transparent bg-danger-soft text-danger-soft-ink',
      },
    },
    defaultVariants: {
      variant: 'neutral',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
