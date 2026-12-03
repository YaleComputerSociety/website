'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';

import { Shell } from '@components/site/ui';
import {
  api,
  ApiError,
  countWord,
  fileSize,
  shortDate,
  type StudentView,
} from '@lib/resume-bank/client';
import { MAX_RESUME_BYTES, RESUME_SPONSORS } from '@lib/resume-bank/config';

import { Field, PaperPage, QuietButton, SponsorLogo, SponsorTile, YearPicker } from './parts';
import { Swap } from './Swap';

type Draft = { name: string; email: string; classYear: number | null; major: string };
const EMPTY_DRAFT: Draft = { name: '', email: '', classYear: null, major: '' };

/** The four steps a student takes the first time. The heading itself says which one they're on. */
const STEPS = [
  {
    heading: 'Add your resume',
    sub: 'One PDF. You can replace it any time.',
    cta: 'Choose sponsors',
  },
  {
    heading: 'Who should see it?',
    sub: "A sponsor sees it only while you're opted in.",
    cta: 'Add your details',
  },
  {
    heading: 'Add your details',
    sub: 'Sponsors see these next to your resume.',
    cta: 'Review',
  },
  {
    heading: 'Check before you share',
    sub: "We'll remind you each month to keep it current.",
    cta: 'Share resume',
  },
];

const PANE_HEIGHT = 'min-h-[280px] sm:min-h-[330px]';
const SIGN_IN_HREF = '/api/auth/redirect?from=/resume-bank';

const messageFrom = (error: unknown) =>
  error instanceof Error ? error.message : 'Something went wrong. Try again.';

const draftIsComplete = (draft: Draft) =>
  draft.name.trim().length >= 2 && /^\S+@\S+\.\S+$/.test(draft.email.trim()) && !!draft.classYear;

export default function ResumeBank() {
  const [status, setStatus] = useState<'loading' | 'signed-out' | 'ready' | 'failed'>('loading');
  const [me, setMe] = useState<StudentView | null>(null);
  // A student with a resume and details manages their sharing; anyone else walks the steps.
  const [mode, setMode] = useState<'steps' | 'manage' | 'edit'>('steps');
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [picks, setPicks] = useState<string[]>([]);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const [resendNote, setResendNote] = useState('');
  const [askingDelete, setAskingDelete] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api
      .me()
      .then((view) => {
        setMe(view);
        if (view.resume && view.profile) setMode('manage');
        else setStep(view.resume ? 1 : 0);
        setStatus('ready');
      })
      .catch((e) => setStatus(e instanceof ApiError && e.status === 401 ? 'signed-out' : 'failed'));
  }, []);

  // While the email is unconfirmed, notice when the student confirms it in another tab.
  const awaitingEmail = status === 'ready' && !!me?.profile && !me.profile.emailVerified;
  useEffect(() => {
    if (!awaitingEmail) return;
    const check = () => {
      if (document.visibilityState !== 'visible') return;
      api
        .me()
        .then(setMe)
        .catch(() => {});
    };
    const timer = setInterval(check, 6000);
    window.addEventListener('focus', check);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', check);
    };
  }, [awaitingEmail]);

  const upload = useCallback(async (file: File | undefined) => {
    if (!file) return;
    setError('');
    if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) {
      setError('Upload your resume as a PDF.');
      return;
    }
    if (file.size > MAX_RESUME_BYTES) {
      setError('Resumes must be 4 MB or smaller.');
      return;
    }
    setUploading(true);
    try {
      setMe(await api.uploadResume(file));
    } catch (e) {
      setError(messageFrom(e));
    } finally {
      setUploading(false);
    }
  }, []);

  const chooseFile = () => fileInput.current?.click();

  const goTo = (next: number) => {
    setDir(next > step ? 1 : -1);
    setError('');
    setStep(next);
  };

  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await task();
    } catch (e) {
      setError(messageFrom(e));
    } finally {
      setBusy(false);
    }
  }

  const saveDetails = (then: () => void) =>
    run(async () => {
      setMe(
        await api.saveProfile({
          name: draft.name,
          email: draft.email,
          classYear: draft.classYear ?? 0,
          major: draft.major,
          reminders: me?.profile?.reminders ?? true,
        })
      );
      then();
    });

  function advance() {
    if (mode === 'edit') {
      saveDetails(() => {
        setDir(-1);
        setMode('manage');
      });
    } else if (step === 2) {
      saveDetails(() => goTo(3));
    } else if (step === 3) {
      run(async () => {
        for (const id of picks) await api.setOptIn(id, true);
        setMe(await api.me());
        setDir(1);
        setMode('manage');
      });
    } else {
      goTo(step + 1);
    }
  }

  const togglePick = (id: string) =>
    setPicks((now) => (now.includes(id) ? now.filter((p) => p !== id) : [...now, id]));

  /** In the manage view a press takes effect straight away. */
  async function toggleShared(id: string) {
    if (!me) return;
    const on = !me.optIns[id];
    const optIns = { ...me.optIns };
    if (on) optIns[id] = new Date().toISOString();
    else delete optIns[id];
    setError('');
    setMe({ ...me, optIns });
    try {
      await api.setOptIn(id, on);
    } catch (e) {
      setError(messageFrom(e));
      api
        .me()
        .then(setMe)
        .catch(() => {});
    }
  }

  const resaveProfile = (reminders: boolean) => {
    const profile = me?.profile;
    if (!profile) return Promise.resolve(null);
    return api.saveProfile({
      name: profile.name,
      email: profile.email,
      classYear: profile.classYear,
      major: profile.major,
      reminders,
    });
  };

  const setReminders = (on: boolean) =>
    run(async () => {
      const saved = await resaveProfile(on);
      if (saved) setMe(saved);
    });

  const resendLink = () =>
    run(async () => {
      const saved = await resaveProfile(me?.profile?.reminders ?? true);
      if (!saved) return;
      setMe(saved);
      setResendNote(
        saved.confirmationSent ? 'Sent. Check your inbox.' : 'Try again in a few minutes.'
      );
    });

  const startEdit = () => {
    const profile = me?.profile;
    if (!profile) return;
    setDraft({
      name: profile.name,
      email: profile.email,
      classYear: profile.classYear,
      major: profile.major,
    });
    setError('');
    setDir(1);
    setMode('edit');
  };

  const deleteEverything = () =>
    run(async () => {
      await api.deleteEverything();
      setMe(await api.me());
      setPicks([]);
      setDraft(EMPTY_DRAFT);
      setAskingDelete(false);
      setDir(-1);
      setStep(0);
      setMode('steps');
    });

  // ---------- What this screen says ----------

  const sponsors = me?.sponsors ?? RESUME_SPONSORS;
  const resume = me?.resume ?? null;
  const profile = me?.profile ?? null;
  const sharedCount = sponsors.filter((s) => me?.optIns[s.id]).length;
  const inSteps = status === 'ready' && mode === 'steps';

  let heading = 'Share your resume with sponsors';
  let sub = 'Sign in with your Yale NetID to add your resume and choose who sees it.';
  if (status === 'failed') {
    heading = "The resume bank didn't load";
    sub = 'Reload the page to try again.';
  } else if (inSteps) {
    ({ heading, sub } = STEPS[step]);
  } else if (status === 'ready' && mode === 'edit') {
    heading = 'Edit your details';
    sub = 'Changing your email pauses sharing until you confirm the new one.';
  } else if (status === 'ready' && profile && !profile.emailVerified) {
    heading = 'Confirm your email to start sharing';
    sub = `We sent a link to ${profile.email}. Sponsors see nothing until you open it.`;
  } else if (status === 'ready') {
    heading = sharedCount
      ? `Shared with ${countWord(sharedCount)} sponsor${sharedCount === 1 ? '' : 's'}`
      : 'Not shared with anyone yet';
    sub = sharedCount
      ? "A sponsor sees it only while you're opted in."
      : 'Pick a sponsor and they can see your resume.';
  }

  const canAdvance =
    mode === 'edit' || step === 2
      ? draftIsComplete(draft)
      : step === 0
        ? !!resume && !uploading
        : step === 1
          ? picks.length > 0
          : true;
  const ctaLabel = mode === 'edit' ? 'Save details' : STEPS[step].cta;

  // ---------- The panel's content ----------

  const dropPane = (
    <Swap
      id={resume ? 'file' : 'prompt'}
      dir={-1}
      ms={560}
      itemClassName={`grid ${PANE_HEIGHT} items-stretch`}
    >
      {resume ? (
        <div className="flex flex-wrap items-center justify-center gap-x-10 gap-y-6 px-6 py-9 sm:flex-nowrap sm:justify-start sm:px-16">
          <PaperPage name={profile?.name} />
          <div className="min-w-0">
            <a
              href="/api/resume-bank/resume"
              target="_blank"
              rel="noopener"
              className="block text-[22px] font-extrabold leading-[1.1] tracking-[-0.025em] text-cream [overflow-wrap:anywhere] hover:underline hover:decoration-white/40 hover:underline-offset-4 sm:text-[26px]"
            >
              {resume.filename}
            </a>
            <p className="mt-2 font-mono text-[13px] text-muted">
              {uploading
                ? 'Uploading the new one'
                : `${fileSize(resume.size)}, added ${shortDate(resume.uploadedAt)}`}
            </p>
            <QuietButton onClick={chooseFile} disabled={uploading} className="mt-2">
              Replace
            </QuietButton>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={chooseFile}
          disabled={uploading}
          className="flex w-full flex-col items-center justify-center gap-2 px-6 py-10 text-center focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-accent"
        >
          <svg
            width="40"
            height="48"
            viewBox="0 0 40 48"
            fill="none"
            aria-hidden="true"
            className={`mb-3 transition-transform duration-300 ease-[cubic-bezier(.2,.7,.2,1)] ${dragging ? '-translate-y-1' : ''}`}
          >
            <path
              d="M6 2h19l13 13v29a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z"
              stroke="#CFCAC1"
              strokeWidth="1.6"
            />
            <path d="M25 2v13h13" stroke="#CFCAC1" strokeWidth="1.6" />
            <path
              d="M21 36V22m-6 6 6-6 6 6"
              stroke="#FFB090"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <strong className="text-[22px] font-extrabold tracking-[-0.02em] text-cream">
            {uploading ? (
              'Uploading your resume'
            ) : (
              <>
                <span className="sm:hidden">Choose your resume</span>
                <span className="hidden sm:inline">Drop your resume here</span>
              </>
            )}
          </strong>
          <span className="text-[14px] text-muted">
            <span className="sm:hidden">A PDF, 4 MB or smaller</span>
            <span className="hidden sm:inline">
              or{' '}
              <span className="text-soft underline decoration-white/30 underline-offset-4">
                choose a file
              </span>
            </span>
          </span>
        </button>
      )}
    </Swap>
  );

  const tilesPane = (isOn: (id: string) => boolean, onToggle: (id: string) => void) => (
    <div className={`grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 sm:gap-3.5 sm:p-7 ${PANE_HEIGHT}`}>
      {sponsors.map((sponsor) => (
        <SponsorTile
          key={sponsor.id}
          sponsor={sponsor}
          on={isOn(sponsor.id)}
          onToggle={() => onToggle(sponsor.id)}
        />
      ))}
    </div>
  );

  const detailsPane = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (canAdvance) advance();
      }}
      className={`grid content-center gap-x-4 gap-y-6 p-5 sm:grid-cols-2 sm:p-10 ${PANE_HEIGHT}`}
    >
      <Field
        label="Full name"
        autoComplete="name"
        value={draft.name}
        onChange={(e) => setDraft({ ...draft, name: e.target.value })}
      />
      <Field
        label="Email"
        type="email"
        autoComplete="email"
        placeholder="you@yale.edu"
        value={draft.email}
        onChange={(e) => setDraft({ ...draft, email: e.target.value })}
      />
      <YearPicker
        value={draft.classYear}
        onChange={(classYear) => setDraft({ ...draft, classYear })}
      />
      <Field
        label="Major (optional)"
        value={draft.major}
        onChange={(e) => setDraft({ ...draft, major: e.target.value })}
      />
      <button type="submit" hidden />
    </form>
  );

  const picked = sponsors.filter((s) => picks.includes(s.id));
  const reviewPane = (
    <div className={`flex flex-col justify-center px-6 py-9 sm:px-14 ${PANE_HEIGHT}`}>
      <p className="max-w-[700px] text-[26px] font-extrabold leading-[1.16] tracking-[-0.03em] text-muted sm:text-[32px]">
        Your resume goes to{' '}
        {picked.map((sponsor, i) => (
          <span key={sponsor.id}>
            <span className="text-cream">{sponsor.name}</span>
            {i < picked.length - 2 ? ', ' : i === picked.length - 2 ? ' and ' : ''}
          </span>
        ))}
        .
      </p>
      <ul className="mt-8 flex flex-wrap items-center gap-x-11 gap-y-5">
        {picked.map((sponsor, i) => (
          <li
            key={sponsor.id}
            className="rb-rise"
            style={{ '--rb-delay': `${300 + i * 80}ms` } as CSSProperties}
          >
            <SponsorLogo sponsor={sponsor} scale={1.15} />
          </li>
        ))}
      </ul>
      {profile && (
        <p className="mt-8 text-[14px] text-muted">
          They&apos;ll see you as {profile.name}, Class of {profile.classYear}
          {profile.major ? `, ${profile.major}` : ''}, at {profile.email}.
        </p>
      )}
    </div>
  );

  let paneId = status as string;
  let pane: ReactNode = <div className={PANE_HEIGHT} />;
  if (status === 'signed-out') {
    pane = (
      <ul
        className={`flex flex-wrap content-center items-center justify-center gap-x-12 gap-y-8 p-10 ${PANE_HEIGHT}`}
      >
        {sponsors.map((sponsor) => (
          <li key={sponsor.id}>
            <SponsorLogo sponsor={sponsor} className="opacity-70" />
          </li>
        ))}
      </ul>
    );
  } else if (inSteps) {
    paneId = `step-${step}`;
    pane = [dropPane, tilesPane((id) => picks.includes(id), togglePick), detailsPane, reviewPane][
      step
    ];
  } else if (status === 'ready' && mode === 'edit') {
    paneId = 'edit';
    pane = detailsPane;
  } else if (status === 'ready') {
    paneId = 'manage';
    pane = tilesPane((id) => !!me?.optIns[id], toggleShared);
  }

  const row = (label: string, value: ReactNode, action: ReactNode) => (
    <div className="flex flex-wrap items-baseline gap-x-6">
      <dt className="w-full text-[15px] text-muted sm:w-[104px] sm:flex-none">{label}</dt>
      <dd className="m-0 min-w-0 flex-1 text-[15px] text-cream">{value}</dd>
      <dd className="m-0">{action}</dd>
    </div>
  );

  return (
    <main className="min-h-[70vh] pb-28 pt-12 sm:pt-16">
      <Shell>
        {/* Remounts once the first answer arrives, so nothing animates on load. */}
        <div key={status === 'loading' ? 'loading' : 'loaded'} className="mx-auto max-w-[880px]">
          <div className="mb-4 flex h-4 items-center whitespace-pre font-mono text-[12.5px] uppercase leading-4 tracking-[0.14em] text-muted">
            Resume bank
            {inSteps && (
              <>
                {', step '}
                <Swap id={step} dir={dir}>
                  <span className="block">{step + 1}</span>
                </Swap>
                {` of ${STEPS.length}`}
              </>
            )}
          </div>

          <div className={status === 'loading' ? 'invisible' : ''}>
            <Swap id={heading} dir={dir} itemClassName="py-[0.06em]">
              <h1 className="text-[clamp(32px,4.4vw,44px)] font-extrabold leading-[1.12] tracking-[-0.035em] text-cream">
                {heading}
              </h1>
            </Swap>
            <Swap id={sub} dir={dir} className="mt-2">
              <p className="text-[16px] leading-6 text-muted">{sub}</p>
            </Swap>
          </div>

          <div
            onDragOver={(e) => {
              if (!inSteps || step !== 0) return;
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              if (!inSteps || step !== 0) return;
              e.preventDefault();
              setDragging(false);
              upload(e.dataTransfer.files[0]);
            }}
            className={`mt-7 overflow-hidden rounded-[28px] transition-colors duration-300 ${
              dragging ? 'bg-[#1c1c1c]' : 'bg-panel'
            }`}
          >
            <Swap id={paneId} axis="x" dir={dir} ms={640}>
              {pane}
            </Swap>
          </div>

          <div
            className={`mt-5 flex flex-wrap items-center justify-end gap-x-6 gap-y-2 ${
              status === 'ready' && mode === 'manage' ? '' : 'min-h-[52px]'
            }`}
          >
            {error && (
              <p role="alert" className="mr-auto text-[14px] text-accent">
                {error}
              </p>
            )}
            {status === 'signed-out' && (
              <a
                href={SIGN_IN_HREF}
                className="inline-flex h-[52px] items-center rounded-full bg-accent px-7 text-[15px] font-bold text-accent-ink transition-transform duration-200 hover:-translate-y-0.5"
              >
                Sign in with Yale
              </a>
            )}
            {status === 'ready' && mode === 'manage' && awaitingEmail && (
              <>
                {resendNote && <p className="text-[14px] text-muted">{resendNote}</p>}
                <QuietButton onClick={resendLink} disabled={busy}>
                  Send the link again
                </QuietButton>
              </>
            )}
            {status === 'ready' && mode !== 'manage' && (
              <>
                {(mode === 'edit' || step > 0) && (
                  <span className="overflow-hidden">
                    <button
                      type="button"
                      onClick={() => {
                        if (mode === 'edit') {
                          setError('');
                          setDir(-1);
                          setMode('manage');
                        } else goTo(step - 1);
                      }}
                      style={{ '--rb-from': 'translateX(110%)' } as CSSProperties}
                      className="rb-in inline-flex min-h-[44px] items-center text-[15px] font-medium text-muted transition-colors hover:text-soft hover:underline hover:underline-offset-4"
                    >
                      {mode === 'edit' ? 'Cancel' : 'Back'}
                    </button>
                  </span>
                )}
                <button
                  type="button"
                  onClick={advance}
                  disabled={!canAdvance || busy}
                  className="inline-flex h-[52px] w-[188px] items-center justify-center overflow-hidden rounded-full bg-accent text-[15px] font-bold text-accent-ink transition-[background-color,color,transform] duration-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cream enabled:hover:-translate-y-0.5 disabled:bg-accent/[0.16] disabled:text-cream/45"
                >
                  <Swap id={ctaLabel} dir={dir} ms={460}>
                    <span className="block whitespace-nowrap leading-[22px]">{ctaLabel}</span>
                  </Swap>
                </button>
              </>
            )}
          </div>

          {status === 'ready' && mode === 'manage' && resume && profile && (
            <div className="rb-rise">
              <dl className="mt-8 grid gap-y-5 sm:gap-y-2">
                {row(
                  'Resume',
                  <>
                    <a
                      href="/api/resume-bank/resume"
                      target="_blank"
                      rel="noopener"
                      className="[overflow-wrap:anywhere] hover:underline hover:decoration-white/40 hover:underline-offset-4"
                    >
                      {resume.filename}
                    </a>
                    <span className="text-muted">
                      {uploading
                        ? ', uploading the new one'
                        : `, ${fileSize(resume.size)}, added ${shortDate(resume.uploadedAt)}`}
                    </span>
                  </>,
                  <QuietButton onClick={chooseFile} disabled={uploading}>
                    Replace
                  </QuietButton>
                )}
                {row(
                  'Details',
                  <>
                    {profile.name}, Class of {profile.classYear}
                    {profile.major ? `, ${profile.major}` : ''}
                    <span className="text-muted">, {profile.email}</span>
                  </>,
                  <QuietButton onClick={startEdit}>Edit</QuietButton>
                )}
                {row(
                  'Reminders',
                  profile.reminders
                    ? "An email each month, and one before a sponsor's event"
                    : 'Off',
                  <QuietButton onClick={() => setReminders(!profile.reminders)} disabled={busy}>
                    {profile.reminders ? 'Turn off' : 'Turn on'}
                  </QuietButton>
                )}
              </dl>

              <Swap id={askingDelete ? 'ask' : 'idle'} className="mt-6">
                {askingDelete ? (
                  <div className="flex flex-wrap items-center gap-x-6">
                    <p className="text-[15px] text-cream">
                      Delete your resume and stop all sharing?
                    </p>
                    <QuietButton onClick={deleteEverything} disabled={busy}>
                      Delete everything
                    </QuietButton>
                    <QuietButton onClick={() => setAskingDelete(false)}>Keep it</QuietButton>
                  </div>
                ) : (
                  <QuietButton onClick={() => setAskingDelete(true)} className="!text-muted">
                    Delete everything
                  </QuietButton>
                )}
              </Swap>
            </div>
          )}

          <input
            ref={fileInput}
            type="file"
            accept="application/pdf,.pdf"
            hidden
            onChange={(e) => {
              upload(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>
      </Shell>
    </main>
  );
}
