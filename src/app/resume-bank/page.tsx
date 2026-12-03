import type { Metadata } from 'next';

import ResumeBank from '@components/resume-bank/ResumeBank';

export const metadata: Metadata = {
  title: 'Resume bank · Yale Computer Society',
  description: 'Upload your resume once and choose which y/cs sponsors can see it.',
};

export default function ResumeBankPage() {
  return <ResumeBank />;
}
