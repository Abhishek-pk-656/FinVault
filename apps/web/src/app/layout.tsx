import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, Spline_Sans_Mono } from 'next/font/google';
import './globals.css';
import { NavigationShell } from '../components/navigation';
import { FinVaultWebProvider } from '../components/providers/FinVaultWebProvider';
import { fetchV1CockpitState } from '../lib/services/v1';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-jakarta',
  display: 'swap',
});

const splineSansMono = Spline_Sans_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-spline-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'FinVault — Private Personal Finance & Ledger',
  description: 'Offline-first personal finance, double-entry ledger, Jars, EMIs, and AES-256 encrypted card vault.',
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const initialState = await fetchV1CockpitState();

  return (
    <html
      lang="en"
      data-theme={initialState.userSettings?.theme_mode === 'dark' ? 'dark' : 'light'}
      className={`${plusJakartaSans.variable} ${splineSansMono.variable} ${
        initialState.userSettings?.theme_mode === 'dark' ? 'dark' : ''
      }`}
    >
      <body className="antialiased">
        <FinVaultWebProvider initialState={initialState}>
          <NavigationShell userEmail={initialState.userEmail}>
            {children}
          </NavigationShell>
        </FinVaultWebProvider>
      </body>
    </html>
  );
}
