// Email notifications via Resend REST API.
// NOTE: In production, proxy this through a Supabase Edge Function so the
// Resend API key is never exposed in the browser bundle. This client helper is
// provided for immediate functionality; set VITE_RESEND_API_KEY to enable.

const RESEND_API_KEY = import.meta.env.VITE_RESEND_API_KEY as string | undefined;
const FROM_EMAIL = (import.meta.env.VITE_RESEND_FROM_EMAIL as string) || 'Leave Planner <noreply@example.com>';
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_ANON = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export async function sendEmail(to: string, subject: string, html: string): Promise<{ error: string | null }> {
  // Preferred secure path: Supabase Edge Function keeps the Resend key server-side.
  if (SUPABASE_URL && SUPABASE_ANON) {
    try {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/send-leave-email`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${SUPABASE_ANON}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ to, subject, html }),
      });
      if (!res.ok) return { error: await res.text() || `Edge function error ${res.status}` };
      return { error: null };
    } catch (err) {
      return { error: err instanceof Error ? err.message : String(err) };
    }
  }

  // Fallback: direct Resend REST call (requires VITE_RESEND_API_KEY; browser-exposed).
  if (!RESEND_API_KEY) {
    console.warn('No email transport configured — skipping email to', to);
    return { error: null };
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from: FROM_EMAIL, to: [to], subject, html }),
    });
    if (!res.ok) {
      const text = await res.text();
      return { error: text || `Resend error ${res.status}` };
    }
    return { error: null };
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) };
  }
}

const wrap = (title: string, body: string) => `
  <div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px">
    <h2 style="color:#4f46e5;margin:0 0 12px">${title}</h2>
    <div style="color:#334155;font-size:14px;line-height:1.6">${body}</div>
    <p style="color:#94a3b8;font-size:12px;margin-top:20px">Aethelgard Leave Planner — automated notification</p>
  </div>`;

export function notifyLeaveSubmitted(to: string, name: string, fy: string, start: string, end: string, days: number) {
  return sendEmail(
    to,
    `Leave Submitted — ${name} (${fy})`,
    wrap('Leave Request Submitted', `<p><b>${name}</b> submitted leave for <b>${start}</b> to <b>${end}</b> (${days} day(s)) under ${fy}.</p>`),
  );
}

export function notifyLeaveDecided(to: string, name: string, status: string, start: string, end: string, reason?: string) {
  return sendEmail(
    to,
    `Leave ${status} — ${name}`,
    wrap(
      `Leave Request ${status}`,
      `<p>The leave request for <b>${name}</b> (<b>${start}</b> to <b>${end}</b>) has been <b>${status}</b>.</p>${
        reason ? `<p style="color:#64748b">Reason: ${reason}</p>` : ''
      }`,
    ),
  );
}