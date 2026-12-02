import React from 'react';
import { redirect } from 'next/navigation';
import { isAuthenticatedSession } from '../../lib/supabase/server';
import { ContactsPageClient } from '../../components/contacts/ContactsPageClient';

export const dynamic = 'force-dynamic';

export default async function ContactsPage() {
  const isAuthed = await isAuthenticatedSession();
  if (!isAuthed) {
    redirect('/login');
  }

  return <ContactsPageClient />;
}
