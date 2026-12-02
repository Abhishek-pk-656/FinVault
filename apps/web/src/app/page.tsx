import React from 'react';
import { redirect } from 'next/navigation';
import { isAuthenticatedSession } from '../lib/supabase/server';
import { HomeCockpitClient } from '../components/home/HomeCockpitClient';

export const revalidate = 0;

export default async function HomeCockpitPage() {
  const isAuthed = await isAuthenticatedSession();
  if (!isAuthed) {
    redirect('/login');
  }

  return (
    <div className="space-y-6">
      {/* Group 1: Hero Net Worth & Safe-to-Spend + Group 2: Current-Month Pulse + Group 3: Upcoming & Wallets */}
      <HomeCockpitClient />
    </div>
  );
}
