import { redirect } from 'next/navigation';

import { me, supabase } from '@/lib/supabase';

/**
 * SIGN IN — email and a link, not a password.
 *
 * Staff accounts are invited, never self-registered, so there is no sign-up on
 * this page and there is not meant to be one. A magic link means there is no
 * console password to be reused, written on a whiteboard, or shared between a
 * technician and whoever is covering his shift.
 *
 * A person who signs in and is not in `staff` is told plainly, and is not told
 * whether the address exists. Being able to probe for staff addresses is the
 * first half of a phishing run.
 */
export default async function SignIn({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string; no?: string }>;
}) {
  if (await me()) redirect('/today');
  const q = await searchParams;

  async function send(form: FormData) {
    'use server';
    const email = String(form.get('email') ?? '').trim();
    if (!email) redirect('/sign-in');

    const db = await supabase();
    await db.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false, emailRedirectTo: process.env.NEXT_PUBLIC_CONSOLE_URL },
    });

    // The same answer either way, on purpose.
    redirect('/sign-in?sent=1');
  }

  return (
    <main style={{ maxWidth: 420, margin: '0 auto', paddingTop: 'var(--s-16)' }}>
      <img src="/spero-logo.png" alt="Spero Energy Resources" style={{ width: 150, marginBottom: 'var(--s-8)' }} />
      <h1 className="t-h1">Spero Control</h1>

      {q.sent ? (
        <div className="needs-none" style={{ marginTop: 'var(--s-6)' }}>
          <b>Check your email</b>
          <p>
            If that address belongs to a member of Spero staff, a sign-in link is on its way. The
            link works once and expires.
          </p>
        </div>
      ) : (
        <>
          <p className="t-body" style={{ marginTop: 'var(--s-4)' }}>
            Staff accounts are invited, not created here. Enter the address the invitation went to
            and we will send a link.
          </p>
          <form action={send} style={{ marginTop: 'var(--s-6)' }}>
            <label className="lab" htmlFor="email">
              Work email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="email"
              style={{
                display: 'block', width: '100%', marginTop: 'var(--s-2)',
                minHeight: 'var(--tap)', padding: '0 var(--s-4)',
                background: 'var(--paper-hi)', color: 'var(--ink)',
                border: 0, borderBottom: '1.5px solid var(--rule-2)',
                fontFamily: 'var(--f-m)', fontSize: 15,
              }}
            />
            <button type="submit" className="btn btn-ink" style={{ width: '100%', marginTop: 'var(--s-6)' }}>
              Send the link
            </button>
          </form>
        </>
      )}

      <p className="t-note" style={{ marginTop: 'var(--s-8)' }}>
        This console shows live operational data and personal information about drivers. Do not
        sign in on a device anybody else uses.
      </p>
    </main>
  );
}
