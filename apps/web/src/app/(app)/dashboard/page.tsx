import { DashboardView } from '@/features/dashboard/dashboard-view';

export const metadata = {
  title: 'Dashboard · DearYear',
};

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string }>;
}) {
  const params = await searchParams;
  const parsedYear = params.year ? Number(params.year) : undefined;
  return <DashboardView initialYear={Number.isInteger(parsedYear) ? parsedYear : undefined} />;
}
