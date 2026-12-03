export const dynamic = 'force-dynamic';

import { getKv } from '@lib/resume-bank/backends';
import { jwtSecret } from '@lib/resume-bank/session';
import { setReminders } from '@lib/resume-bank/store';
import { readUnsubscribeToken } from '@lib/resume-bank/tokens';

const page = (title: string, body: string, status = 200) =>
  new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} · y/cs</title></head>
<body style="margin:0;background:#0a0a0a;color:#f5f3ef;font-family:system-ui,sans-serif">
<main style="max-width:480px;margin:0 auto;padding:96px 24px">
<p style="font-size:22px;font-weight:800;letter-spacing:-0.03em;margin:0 0 40px">y<span style="color:#ffb090">/</span>cs</p>
<h1 style="font-size:32px;line-height:1.05;letter-spacing:-0.03em;margin:0 0 16px">${title}</h1>
${body}
</main></body></html>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }
  );

const text = (content: string) =>
  `<p style="font-size:17px;line-height:26px;color:#cfcac1;margin:0 0 28px">${content}</p>`;

const netidFrom = (request: Request) => {
  const token = new URL(request.url).searchParams.get('t') ?? '';
  return readUnsubscribeToken(token, jwtSecret());
};

/**
 * The link in a reminder email. It only shows a button, because mail scanners open
 * links on their own and must not be able to unsubscribe anyone.
 */
export async function GET(request: Request) {
  if (!netidFrom(request)) {
    return page(
      'That link is not valid',
      text('Open the link from your latest reminder email.'),
      400
    );
  }
  return page(
    'Stop resume reminders?',
    `${text("You won't get monthly or pre-event reminders. Your resume and your sponsor choices stay as they are.")}
<form method="post"><button style="font:700 15px system-ui,sans-serif;background:#ffb090;color:#1a0e08;border:0;border-radius:999px;padding:14px 26px;cursor:pointer">Stop reminders</button></form>`
  );
}

/** The button above, and the one-click unsubscribe that mail apps send. */
export async function POST(request: Request) {
  const netid = netidFrom(request);
  if (!netid)
    return page(
      'That link is not valid',
      text('Open the link from your latest reminder email.'),
      400
    );
  await setReminders(getKv(), netid, false);
  return page(
    'Reminders are off',
    text('You can turn them back on any time from the resume bank.')
  );
}
