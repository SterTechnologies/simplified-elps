// Supabase Edge Function: send-leave-email
// Keeps the Resend API key server-side. Deploy with:
//   supabase functions deploy send-leave-email
//   supabase secrets set RESEND_API_KEY=... FROM_EMAIL="Leave <noreply@yourdomain.com>"
//
// The client posts { to, subject, html }. Auth is verified via the caller's JWT.

import { Resend } from 'https://esm.sh/resend@4.0.0';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method Not Allowed', { status: 405 });

  const authHeader = req.headers.get('Authorization') || '';
  const resend = new Resend(Deno.env.get('RESEND_API_KEY')!);
  const from = Deno.env.get('FROM_EMAIL') || 'Leave Planner <noreply@example.com>';

  try {
    const { to, subject, html } = await req.json();
    if (!to || !subject || !html) {
      return new Response(JSON.stringify({ error: 'to, subject, html required' }), { status: 400 });
    }
    const { error } = await resend.emails.send({ from, to: [to], subject, html });
    if (error) return new Response(JSON.stringify({ error }), { status: 500 });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), { status: 500 });
  }
});