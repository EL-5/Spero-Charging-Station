import Link from 'next/link';

import { DEST, RAIL, type DestKey } from '@/lib/can';
import { requireMe } from '@/lib/supabase';

/**
 * THE RAIL — seven destinations, and a role sees only its own.
 *
 * A destination a role cannot reach is not greyed out and not hidden behind a
 * tooltip: it is not rendered, and its route refuses. Hiding a door somebody
 * could still walk through is the kind of security that reads as security and
 * is not any.
 *
 * The wizard is deliberately absent from the rail. It is reached from a button
 * on Today and on Chargers, because "add a charger" is something you decide to
 * do while looking at the estate, not something you navigate to.
 */
export default async function RailLayout({ children }: { children: React.ReactNode }) {
  const me = await requireMe();
  const mine = RAIL[me.role];

  return (
    <div className="frame">
      <nav id="rail" aria-label="Destinations">
        <div className="rail-head">
          {/* The mark is reproduced, never redrawn, and dropped on night
              stock where there is no reversed version. */}
          <img src="/spero-mark.png" alt="" />
          <span className="lab-i">Spero Control</span>
        </div>

        <div className="rnav">
          {mine.map((k) => {
            const d = DEST.find((x) => x.k === (k as DestKey))!;
            return (
              <Link key={k} href={`/${k}`}>
                <b>{d.t}</b>
                <span>{d.w}</span>
              </Link>
            );
          })}
        </div>

        <div className="rail-foot">
          <div className="lab">{me.role}</div>
          <div className="t-note" style={{ marginTop: 2 }}>
            {me.name ?? me.email ?? 'Signed in'}
          </div>
          {me.sites ? (
            <div className="t-note" style={{ marginTop: 6 }}>
              {me.sites.length === 1 ? 'One site' : `${me.sites.length} sites`}
            </div>
          ) : null}
          <form action="/sign-out" method="post" style={{ marginTop: 12 }}>
            <button type="submit" className="btn-quiet">
              Sign out
            </button>
          </form>
        </div>
      </nav>

      <main>{children}</main>
    </div>
  );
}
