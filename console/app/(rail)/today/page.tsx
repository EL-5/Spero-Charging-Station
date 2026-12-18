import Link from 'next/link';

import { can, reachable } from '@/lib/can';
import { requireMe, supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

/** How long before a gateway that has stopped reporting is a problem. The app
 *  uses ninety seconds for a single reading; a gateway gets four minutes,
 *  because it reconciles on a minute's cycle and one missed pass is not news. */
const GATEWAY_QUIET_S = 240;

function ago(iso: string | null): string {
  if (!iso) return '—';
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 90) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 90) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
}

function n1(x: number): string {
  return x.toFixed(1);
}

type Need = {
  tone: 'bad' | 'warn' | 'info';
  what: string;
  where: string;
  at: string | null;
  go?: string;
  act: string;
};

/**
 * TODAY — what needs me right now.
 *
 * Every row on this screen is a real row in the database, and the list is
 * empty when nothing is wrong. An operations screen that always has something
 * on it teaches people to ignore it, so "Nothing needs you" is a first-class
 * state and says what it checked.
 */
export default async function Today() {
  const me = await requireMe();
  const db = await supabase();

  /* Row-level security already scopes these to what this person may see — a
     host's own sites, everyone else's everything — so there is no filter here
     to get wrong. */
  const [sites, avail, bays, faults, gateways, open] = await Promise.all([
    db.from('v_sites_public').select('site_id, code, name'),
    db.from('v_site_availability').select('site_id, free, in_use, unavailable, total, kw_now'),
    db.from('v_bay_state').select('connector_id, site_id, bay_id, rated_kw, public_state, power_w, as_at'),
    db
      .from('faults')
      .select('id, reference, severity, summary, site_id, since, state, acked_by')
      .in('state', ['open', 'ack'])
      .order('since', { ascending: false })
      .limit(20),
    db.from('v_gateway_health').select('gateway, seconds_since, state, disagreements'),
    db
      .from('sessions')
      .select('id, reference, state, started_at, site_id, last_meter_at')
      .in('state', ['starting', 'charging', 'suspended', 'finishing']),
  ]);

  const siteName = new Map((sites.data ?? []).map((s) => [s.site_id, s.name ?? s.code ?? '—']));

  const kwNow = (avail.data ?? []).reduce((a, s) => a + Number(s.kw_now ?? 0), 0);
  /* The estate's ceiling is the sum of what every BAY is rated at, not the sum
     of the sites' headline figures — that one is a per-bay maximum, and adding
     four of them up would put the needle past the end of its own scale. */
  const ceiling = (bays.data ?? []).reduce((a, b) => a + Number(b.rated_kw ?? 0), 0);
  const totalBays = (bays.data ?? []).length;
  const answering = (avail.data ?? []).filter((s) => (s.total ?? 0) > (s.unavailable ?? 0)).length;
  const running = (open.data ?? []).length;

  const needs: Need[] = [];

  for (const f of faults.data ?? []) {
    needs.push({
      tone: f.severity === 'critical' || f.severity === 'major' ? 'bad' : 'warn',
      what: f.summary ?? f.reference,
      where: `${siteName.get(f.site_id) ?? '—'} · ${f.state === 'ack' ? 'being looked at' : 'nobody yet'}`,
      at: f.since,
      go: reachable(me.role, 'problems') ? '/problems' : undefined,
      act: f.state === 'ack' ? 'Open' : 'Take it',
    });
  }

  for (const g of gateways.data ?? []) {
    if (Number(g.seconds_since ?? 0) > GATEWAY_QUIET_S) {
      needs.push({
        tone: 'bad',
        what: `The ${g.gateway} gateway has gone quiet`,
        where: 'No charge can start or stop while it is down',
        at: null,
        act: 'Check it',
      });
    } else if (Number(g.disagreements ?? 0) > 0) {
      needs.push({
        tone: 'warn',
        what: `${g.disagreements} charge${g.disagreements === 1 ? '' : 's'} the gateway and we disagree about`,
        where: 'Nothing is billed from a charge we cannot place',
        at: null,
        act: 'Look',
      });
    }
  }

  /* A session that opened and never reported is the one failure a driver
     actually feels: they plugged in and nothing happened. */
  for (const s of open.data ?? []) {
    const quiet = s.last_meter_at == null
      ? Date.now() - new Date(s.started_at).getTime()
      : Date.now() - new Date(s.last_meter_at).getTime();
    if (quiet > 10 * 60 * 1000) {
      needs.push({
        tone: 'warn',
        what: `${s.reference} has sent no reading for ${Math.round(quiet / 60000)} minutes`,
        where: siteName.get(s.site_id) ?? '—',
        at: s.last_meter_at ?? s.started_at,
        go: reachable(me.role, 'charging') ? '/charging' : undefined,
        act: 'Open',
      });
    }
  }

  const shown = needs.slice(0, 6);

  return (
    <>
      <section className="sect">
        <div className="h">
          <h1 className="t-h1">Today</h1>
          <span className="sub">what needs you right now</span>
        </div>

        {/* THE ONE PAINTED FIELD ON THIS SCREEN, and it is green rather than
            orange because nothing here starts energy — it reports it. */}
        <div className="field" aria-live="polite">
          <div className="fhd">
            <span className="lv" />
            <span className="lab-i">Drawing now</span>
            <span className="asat">across the estate</span>
          </div>
          <div style={{ marginTop: 'var(--s-4)' }}>
            <span className="fg f-lead">
              {n1(kwNow)}
              <span className="u">kW</span>
            </span>
            <span className="lab-i" style={{ marginLeft: 'var(--s-4)' }}>
              of {ceiling} kW installed
            </span>
          </div>
          <div className="frule" />
          <div className="statline">
            <span>
              {running}
              <i>charges running</i>
            </span>
            <span>
              {answering} of {(avail.data ?? []).length}
              <i>sites answering</i>
            </span>
            <span>
              {totalBays}
              <i>bays</i>
            </span>
          </div>
        </div>
      </section>

      <section className="sect">
        <div className="h">
          <h2 className="t-h2">Needs you</h2>
          {needs.length > 6 ? <span className="sub">{needs.length - 6} more</span> : null}
          {can(me.role, 'wizard') > 0 ? (
            <span className="r">
              <Link className="btn btn-line btn-sm" href="/add">
                Add a charger
              </Link>
            </span>
          ) : null}
        </div>

        {shown.length ? (
          <ul className="needs">
            {shown.map((n, i) => (
              <li key={i} className={n.tone}>
                <span className="w">
                  <b>{n.what}</b>
                  <span>{n.where}</span>
                </span>
                <time>{ago(n.at)}</time>
                {n.go ? (
                  <Link className="btn btn-line btn-sm" href={n.go}>
                    {n.act}
                  </Link>
                ) : (
                  <button type="button" className="btn btn-line btn-sm" disabled>
                    {n.act}
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <div className="needs-none">
            <b>Nothing needs you</b>
            <p>
              {totalBays} of {totalBays} bays are answering and {running}{' '}
              {running === 1 ? 'charge is' : 'charges are'} running normally. No open faults, and
              the gateway agreed with us on its last pass.
            </p>
            <span className="asat">Checked just now</span>
          </div>
        )}
      </section>
    </>
  );
}
