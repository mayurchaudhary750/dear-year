import type { Metadata, Viewport } from 'next';
import { IBM_Plex_Mono, Newsreader, Plus_Jakarta_Sans } from 'next/font/google';
import { Toaster } from 'sonner';
import { AuthProvider } from '@/features/auth/auth-context';
import '@/styles/globals.css';

const newsreader = Newsreader({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  style: ['normal', 'italic'],
  variable: '--font-display',
  display: 'swap',
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'DearYear · Make every day count.',
  description:
    'Track daily habits, a 365/366-day calendar, annual goals, and private journal entries anchored to your timezone. Export JSON or CSV anytime.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${newsreader.variable} ${plusJakartaSans.variable} ${ibmPlexMono.variable}`}
    >
      <body className="min-h-screen font-sans antialiased bg-canvas text-ink">
        <AuthProvider>{children}</AuthProvider>
        <Toaster
          position="top-center"
          offset={16}
          mobileOffset={{ top: 68 }}
          toastOptions={{
            style: {
              background: '#FCFBF7',
              color: '#181713',
              border: '1px solid #DDD5C7',
              borderRadius: '10px',
              boxShadow: '0 10px 30px rgba(24, 23, 19, 0.08)',
              fontFamily: 'var(--font-sans)',
            },
          }}
        />
      </body>
    </html>
  );
}
