import type { Metadata } from 'next';

import SponsorBank from '@components/resume-bank/SponsorBank';

export const metadata: Metadata = {
  title: 'Resume bank for sponsors · Yale Computer Society',
  description: 'y/cs sponsors sign in here to see the resumes students chose to share with them.',
  robots: { index: false },
};

export default function SponsorResumesPage() {
  return <SponsorBank />;
}
