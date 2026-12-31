import { cn } from '@/lib/utils';

export function BrandMark({
  year = 2027,
  compact = false,
  className,
}: {
  year?: number;
  compact?: boolean;
  className?: string;
}) {
  return (
    <span className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <span
        aria-hidden="true"
        className="relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-border-strong bg-surface shadow-card"
      >
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
          <path
            d="M4.5 2.75H13.5C14.0523 2.75 14.5 3.19772 14.5 3.75V15.1L9 11.95L3.5 15.1V3.75C3.5 3.19772 3.94772 2.75 4.5 2.75Z"
            fill="#1F4A38"
          />
          <circle cx="9" cy="6.6" r="1.6" fill="#F6F2EA" />
          <circle cx="13.8" cy="3.6" r="1.9" fill="#B04E32" stroke="#FCFBF7" strokeWidth="1" />
        </svg>
      </span>
      {!compact && (
        <span className="font-display text-[19px] leading-none tracking-[-0.02em] text-ink">
          <span className="font-medium">DearYear</span>{' '}
          <span className="italic font-medium text-accent tabular-nums">{year}</span>
        </span>
      )}
    </span>
  );
}
