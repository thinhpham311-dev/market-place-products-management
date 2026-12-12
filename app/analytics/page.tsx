'use client';

import React, { Suspense } from 'react';
import { SalesAnalyticsView } from '@/components/dashboard/analytics/SalesAnalyticsView';

export default function AnalyticsPage() {
  return (
    <Suspense fallback={null}>
      <SalesAnalyticsView />
    </Suspense>
  );
}
