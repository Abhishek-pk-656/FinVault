import React, { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { isAuthenticatedSession } from '../../lib/supabase/server';
import { ActivityPageClient } from '../../components/activity/ActivityPageClient';

export const dynamic = 'force-dynamic';

export default async function ActivityPage() {
  const isAuthed = await isAuthenticatedSession();
  if (!isAuthed) {
    redirect('/login');
  }

  return (
    <Suspense fallback={<div className="py-12 text-sm opacity-60">Loading Activity...</div>}>
      <ActivityPageClient />
    </Suspense>
  );
}
