'use client';

import * as React from 'react';
import Link from 'next/link';
import { BrandMark } from '@/components/shared/brand-mark';
import { ErrorState } from '@/components/shared/error-state';
import { Skeleton } from '@/components/ui/skeleton';
import { sharingApi } from '@/features/sharing/api';
import type { ShareCardFormat, ShareCardSnapshotModel } from '@/features/sharing/card-svg-renderer';
import { ShareCardPoster } from '@/features/sharing/share-card-poster';
import { getApiErrorMessage, getApiErrorRequestId } from '@/lib/api-client';

export default function PublicSharePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = React.use(params);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);
  const [data, setData] = React.useState<{
    cardType: string;
    format: ShareCardFormat;
    snapshot: ShareCardSnapshotModel;
  } | null>(null);

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setData(null);
    sharingApi
      .readPublic(token)
      .then((res) => {
        if (active) {
          setData({
            cardType: res.cardType,
            format: res.format === 'SQUARE_1_1' ? 'SQUARE_1_1' : 'STORY_9_16',
            snapshot: res.snapshot as unknown as ShareCardSnapshotModel,
          });
        }
      })
      .catch((err) => {
        if (active) setError(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-12">
      <Link href="/" className="mb-8" aria-label={`DearYear ${data?.snapshot.trackingYear ?? 2027}`}>
        <BrandMark year={data?.snapshot.trackingYear ?? 2027} />
      </Link>

      {loading ? (
        <Skeleton className="h-[480px] w-[270px] rounded-[16px]" />
      ) : error || !data ? (
        <div className="w-full max-w-md">
          <ErrorState
            title="Share link unavailable"
            message={getApiErrorMessage(error)}
            requestId={getApiErrorRequestId(error)}
          />
        </div>
      ) : (
        <ShareCardPoster snapshot={data.snapshot} format={data.format} className="max-w-[360px]" />
      )}
    </main>
  );
}
