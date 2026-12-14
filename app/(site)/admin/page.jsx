import Admin from '@/components/organisers/Admin';

export const metadata = { title: 'Review queue', robots: { index: false, follow: false } };

export default function AdminPage() {
  return <main className="page page-narrow"><Admin /></main>;
}
