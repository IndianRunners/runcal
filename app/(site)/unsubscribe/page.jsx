import { Suspense } from 'react';
import Unsubscribe from '@/components/account/Unsubscribe';

export const metadata = { title: 'Stop reminder emails', robots: { index: false, follow: false } };

export default function UnsubscribePage() {
  return <main className="page page-narrow"><Suspense fallback={null}><Unsubscribe /></Suspense></main>;
}
