// The small standalone pages that emailed links open (confirm email, stop reminders).
// They only ever show a button first, because mail scanners open links on their own
// and must not be able to confirm or unsubscribe anyone.

/** `title`, `message` and `button.label` are fixed strings from our own code, never user input. */
export function linkPage(
  title: string,
  message: string,
  options: {
    status?: number;
    button?: { label: string };
    link?: { label: string; href: string };
  } = {}
): Response {
  const { status = 200, button, link } = options;
  const action = button
    ? `<form method="post"><button style="font:700 15px system-ui,sans-serif;background:#ffb090;color:#1a0e08;border:0;border-radius:999px;padding:14px 26px;cursor:pointer">${button.label}</button></form>`
    : link
      ? `<a href="${link.href}" style="display:inline-block;font:700 15px system-ui,sans-serif;background:#ffb090;color:#1a0e08;text-decoration:none;border-radius:999px;padding:14px 26px">${link.label}</a>`
      : '';
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${title} · y/cs</title></head>
<body style="margin:0;background:#0a0a0a;color:#f5f3ef;font-family:system-ui,sans-serif">
<main style="max-width:480px;margin:0 auto;padding:96px 24px">
<p style="font-size:22px;font-weight:800;letter-spacing:-0.03em;margin:0 0 40px">y<span style="color:#ffb090">/</span>cs</p>
<h1 style="font-size:32px;line-height:1.05;letter-spacing:-0.03em;margin:0 0 16px">${title}</h1>
<p style="font-size:17px;line-height:26px;color:#cfcac1;margin:0 0 28px">${message}</p>
${action}
</main></body></html>`,
    {
      status,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      },
    }
  );
}
