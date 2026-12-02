import { redirect } from 'next/navigation';

export default function LegacyCashFlowPage() {
  redirect('/activity?tab=stats');
}
