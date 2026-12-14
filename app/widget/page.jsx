import { Suspense } from 'react';
import Widget from '@/components/calendar/Widget';
import { upcoming, row, BUILD_DAY } from '@/lib/catalog';

export const metadata = { title: 'RunCal widget', robots: { index: false, follow: true } };

export default function WidgetPage() {
  return (
    <Suspense fallback={null}>
      <Widget rows={upcoming.map(row)} buildDay={BUILD_DAY} />
    </Suspense>
  );
}
