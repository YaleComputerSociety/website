import type { Metadata } from 'next';

import BoardAdmin from '@components/resume-bank/BoardAdmin';

export const metadata: Metadata = {
  title: 'Resume bank board · Yale Computer Society',
  robots: { index: false },
};

export default function ResumeBankAdminPage() {
  return <BoardAdmin />;
}
