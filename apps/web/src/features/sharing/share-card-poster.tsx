'use client';

import * as React from 'react';
import { renderShareCardSvg, type ShareCardFormat, type ShareCardSnapshotModel } from './card-svg-renderer';
import { cn } from '@/lib/utils';

export function ShareCardPoster({
  snapshot,
  format,
  className,
}: {
  snapshot: ShareCardSnapshotModel;
  format: ShareCardFormat;
  className?: string;
}) {
  const dataUrl = React.useMemo(() => {
    const svg = renderShareCardSvg(snapshot, format);
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }, [snapshot, format]);

  return (
    <img
      src={dataUrl}
      alt={snapshot.headline}
      className={cn(
        'block h-auto w-full rounded-[16px] border border-border shadow-popover',
        format === 'STORY_9_16' ? 'max-w-[300px] aspect-[9/16]' : 'max-w-[380px] aspect-square',
        className,
      )}
    />
  );
}
