import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import DevBench from '@components/resume-bank/DevBench';
import { devToolsOn } from '@lib/resume-bank/dev';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Resume bank test bench',
  robots: { index: false },
};

export default function ResumeBankDevPage() {
  if (!devToolsOn()) notFound();
  return <DevBench />;
}
