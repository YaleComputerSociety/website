import type { Metadata } from 'next';

import SponsorVerify from '@components/resume-bank/SponsorVerify';

export const metadata: Metadata = {
  title: 'Sign in · Yale Computer Society',
  robots: { index: false },
  // The address holds a one-time code, so it is never passed on to another site.
  referrer: 'no-referrer',
};

export default function SponsorVerifyPage({
  searchParams,
}: {
  searchParams: { token?: string | string[] };
}) {
  const token = typeof searchParams.token === 'string' ? searchParams.token : '';
  return <SponsorVerify token={token} />;
}
