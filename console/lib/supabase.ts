import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { type Role, ROLES } from '@/lib/can';

/**
 * EVERY QUERY IN THIS CONSOLE RUNS AS THE PERSON SIGNED IN.
 *
 * There is no service-role client here and there is not meant to be one. The
 * database already knows who may see what — `auth_role()`, `auth_sites()` and
 * `require_staff()` have been there since migration 0002 — so a console that
 * queried as the service role would be throwing that away and re-implementing
 * it in TypeScript, where it would drift. Where a screen genuinely needs more
 * than the signed-in person may see, the answer is a SECURITY DEFINER function
 * with its own rules, not a key that skips them.
 */
export async function supabase() {
  const store = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => store.getAll(),
        setAll: (list) => {
          try {
            list.forEach(({ name, value, options }) => store.set(name, value, options));
          } catch {
            /* A Server Component cannot set cookies. The middleware refreshes
               the session on every request, so this is the harmless half of
               the pair rather than a lost token. */
          }
        },
      },
    },
  );
}

export type Me = {
  id: string;
  name: string | null;
  email: string | null;
  role: Role;
  /** Null means every site. A host is scoped to the sites they host. */
  sites: string[] | null;
};

/**
 * Who is reading this page, or nobody.
 *
 * A signed-in person who is not in `staff` is NOT a member of staff. That
 * happens — a driver's own account, or someone whose access was withdrawn —
 * and it must read as signed out rather than as an error, because an error
 * page with a stack trace is a worse thing to hand a stranger.
 */
export async function me(): Promise<Me | null> {
  const db = await supabase();

  const { data: auth } = await db.auth.getUser();
  if (!auth.user) return null;

  const { data, error } = await db
    .from('staff')
    .select('id, name, email, role, all_sites, state')
    .eq('auth_uid', auth.user.id)
    .maybeSingle();

  if (error || !data) return null;
  if (data.state !== 'active') return null;
  if (!ROLES.includes(data.role as Role)) return null;

  let sites: string[] | null = null;
  if (!data.all_sites) {
    const { data: rows } = await db.from('staff_sites').select('site_id').eq('staff_id', data.id);
    sites = (rows ?? []).map((r: { site_id: string }) => r.site_id);
  }

  return {
    id: data.id,
    name: data.name,
    email: data.email,
    role: data.role as Role,
    sites,
  };
}

/** For a page that cannot be drawn at all without knowing who is reading. */
export async function requireMe(): Promise<Me> {
  const who = await me();
  if (!who) redirect('/sign-in');
  return who;
}
