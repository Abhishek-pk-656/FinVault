import React from 'react';
import { redirect } from 'next/navigation';
import { isAuthenticatedSession } from '../../lib/supabase/server';
import { SettingsPageClient } from '../../components/settings/SettingsPageClient';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const isAuthed = await isAuthenticatedSession();
  if (!isAuthed) {
    redirect('/login');
  }

  return <SettingsPageClient />;
}
