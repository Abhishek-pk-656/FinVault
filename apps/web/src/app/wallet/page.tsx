import React, { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { isAuthenticatedSession } from '../../lib/supabase/server';
import { WalletPageClient } from '../../components/wallet/WalletPageClient';

export const revalidate = 0;

export default async function WalletPage() {
  const isAuthed = await isAuthenticatedSession();
  if (!isAuthed) {
    redirect('/login');
  }

  return (
    <div className="space-y-6">
      {/* Group 1: Summary + Group 2: Accounts/Jars/EMIs + Group 3: Card Vault Sleeve */}
      <Suspense fallback={null}>
        <WalletPageClient />
      </Suspense>
    </div>
  );
}
