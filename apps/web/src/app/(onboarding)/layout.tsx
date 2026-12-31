import { RequireAuth } from '@/features/auth/require-auth';

export default function OnboardingGroupLayout({ children }: { children: React.ReactNode }) {
  return <RequireAuth>{children}</RequireAuth>;
}
