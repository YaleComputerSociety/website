'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { Shell } from '@components/site/ui';
import { messageFrom, sponsorApi } from '@lib/resume-bank/client';

import { Lead, PRIMARY, PrimaryButton } from './parts';

/**
 * Where a sponsor's emailed link lands. The link is only spent when the button is pressed,
 * so a mail scanner that opens it first can't use it up.
 */
export default function SponsorVerify({ token }: { token: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(token ? '' : 'This link is missing its sign-in code.');

  async function signIn() {
    setBusy(true);
    try {
      await sponsorApi.verify(token);
      router.replace('/sponsors/resumes');
    } catch (e) {
      setProblem(messageFrom(e));
      setBusy(false);
    }
  }

  return (
    <main className="min-h-[70vh] pb-28 pt-12 sm:pt-16">
      <Shell>
        <div className="mx-auto max-w-[880px]">
          <Lead
            eyebrow="Resume bank, for sponsors"
            heading={problem ? "That link doesn't work any more" : 'Finish signing in'}
            sub={problem || 'This opens the resume bank in this browser. The link works once.'}
          />
          <div className="mt-8">
            {problem ? (
              <Link href="/sponsors/resumes" className={`${PRIMARY} px-7 hover:-translate-y-0.5`}>
                Get a new link
              </Link>
            ) : (
              <PrimaryButton
                label={busy ? 'Signing in' : 'Open the resume bank'}
                onClick={signIn}
                disabled={busy}
                className="w-[220px]"
              />
            )}
          </div>
        </div>
      </Shell>
    </main>
  );
}
