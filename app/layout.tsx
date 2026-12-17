import type { Metadata } from 'next';
import './globals.css';
import { FamilyProvider } from '@/lib/store/familyStore';
import { UserScopedStorageInit } from '@/components/storage/UserScopedStorageInit';
import { AppUpdateMonitor } from '@/components/system/AppUpdateMonitor';

export const metadata: Metadata = {
  title: 'Family Wealth App — Parivar Finance & Vault',
  description: 'Single app to track family wealth, expenses, udhar, documents, and medical history.',
  manifest: '/manifest.webmanifest',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="hi" suppressHydrationWarning>
      <body className="min-h-screen bg-[#E7E1D2] antialiased" suppressHydrationWarning>
        <UserScopedStorageInit />
        <AppUpdateMonitor />
        <FamilyProvider>
          {children}
        </FamilyProvider>
      </body>
    </html>
  );
}
