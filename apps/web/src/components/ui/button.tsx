import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-control text-sm font-medium transition-all duration-150 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        default:
          'bg-accent text-accent-foreground shadow-[0_1px_2px_rgba(23,42,33,0.18),inset_0_1px_0_rgba(255,255,255,0.14)] hover:bg-accent-hover hover:shadow-[0_4px_14px_-4px_rgba(31,74,56,0.38)]',
        secondary: 'bg-subtle text-ink border border-border hover:bg-muted',
        outline: 'border border-border-strong bg-surface/85 text-ink hover:bg-surface hover:border-ink/40',
        ghost: 'text-ink-secondary hover:bg-subtle/80 hover:text-ink',
        destructive: 'bg-danger text-white hover:opacity-90',
        soft: 'bg-accent-soft text-accent-soft-ink hover:bg-[#d5e3d9]',
      },
      size: {
        default: 'h-10 px-4 py-2',
        sm: 'h-8 px-3 text-xs rounded-[8px]',
        lg: 'h-11 px-6 text-[14.5px] rounded-full',
        pill: 'h-9 px-4 rounded-full text-[13px]',
        icon: 'h-9 w-9 rounded-[9px]',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  },
);
Button.displayName = 'Button';
